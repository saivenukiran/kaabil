# Voice agent: Sarvam phones the person

An optional second way to reach the person: at a dose time, Sarvam's voice agent rings their ordinary phone, speaks Telugu (or Hindi or English if they answer in it), and uses Kaabil's API as its tools. The endpoints are in [endpoints.md](endpoints.md) (area "Voice agent"). Off unless the server has `SARVAM_AGENT_TOOL_TOKEN`.

The agent itself (prompt, voice, languages, tools) lives on Sarvam Samvaad as the agent "Kaabil" (`Conversatio-dc9bfa32-323c`). This repository holds the server side only.

## How a call goes

1. A family member asks for a call: `POST /api/care/groups/:id/agent-call` with the medicine, the dose time and the person's number. The number goes to Sarvam for this call and is not stored by Kaabil.
2. The server signs a **call reference** (person, medicine, dose slot, 30 minutes) and asks Sarvam to ring, passing the agent's variables: `addressWord`, `medicineName`, `strength`, `doseTime`, `callRef`.
3. During the call the agent calls its tools. Each sends `Authorization: Bearer <tool token>` (kept in Sarvam's secret store) and `x-kaabil-call: {{callRef}}`:

| Agent tool | Endpoint | What happens |
|---|---|---|
| `record_dose_taken` | `POST /api/agent/doses` | The dose is saved for the call's slot (once), via voice. The family sees it live |
| `snooze_reminder` | `POST /api/agent/snooze` | The server rings again in 10 minutes, at most 3 times per dose |
| `log_checkin` | `POST /api/agent/checkin` `{ note }` | A note in the family's conversation |
| `notify_family` | `POST /api/agent/alerts` `{ reason, note? }` | `emergency` and `missed_dose` raise the usual alerts (with the family's consent); `unwell` and `scam_alert` arrive as messages |
| `send_family_message` | `POST /api/agent/messages` `{ text }` | A message from the person, "by phone call" |
| `get_today` (new) | `GET /api/agent/today` | Today's medicines with the times already taken, whether this call's dose is taken, and today's everyday reminders |
| `read_family_messages` (new) | `POST /api/agent/family-messages` | The family's unread messages to read aloud; they are then marked read |

The agent can only act on the slot its reference names, and a reference cannot be altered or reused after 30 minutes.

## Not like the app's own voice flow

In the apps, fixed word rules in `@kaabil/core` decide what the person meant, and Kaabil says only reviewed sentences. On a phone call **the agent's language model decides** when it heard a clear yes, and it speaks its own sentences. Its prompt carries the same rules (ask before saving; "yes, later" is not a yes; no medical advice; 112 in an emergency), but they are instructions to a model, not code. Treat this path as a pilot: test it with real people, read the call logs, and keep the family's missed-dose alert on.

Other limits:
- A snoozed re-call is a timer in the server process: a restart forgets it (the missed-dose check still runs).
- Sarvam keeps call logs and recordings in its own analytics. Kaabil stores no audio, but Sarvam may: check the workspace's retention before real use.
- The agent's Telugu sentences are written in its prompt on Sarvam, not in `packages/core/src/i18n/languages/te.ts`, so they have not been through the native-speaker review.

## Setting it up

1. Make a tool token (`openssl rand -base64 32`). Put it in `.env` as `KAABIL_SARVAM_AGENT_TOOL_TOKEN`, and in Sarvam (Settings, Secrets) for the agent's tools.
2. The API must be reachable from the internet over HTTPS (Sarvam calls it): the edge Worker in `packages/edge` does that.
3. In the agent on Sarvam, point each tool at `https://<your host>/api/agent/...` as in the table, with bearer auth from the secret and the header `x-kaabil-call: {{callRef}}`; add the agent variable `callRef`. Commit a new version and set `KAABIL_SARVAM_AGENT_APP_VERSION` to it.
4. For calls to be placed: a telephony connection and number in Sarvam (Phone numbers), then `KAABIL_SARVAM_AGENT_API_KEY`, `_ORG_ID`, `_WORKSPACE_ID`, `_CONNECTION_ID` and `_PHONE_NUMBER`. Without them the tools still work, and "call now" answers 503 `not_set_up`.
