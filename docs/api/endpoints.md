# API reference

> **Generated** from `packages/contract/src/routes.ts` and the schemas in `packages/contract/src/schemas.ts` by `scripts/gen-api-docs.mjs`. Do not edit by hand; run `pnpm exec tsx scripts/gen-api-docs.mjs`. Tests check that this list is exactly the server's endpoints. The same content as OpenAPI 3.1 is in [`openapi.json`](openapi.json).

Start with the [guide](README.md) for conventions (errors, sign-in, live events) and a worked example. The `curl` examples assume `BASE` is the address (for example `http://localhost:8080`), `cookies.txt` is a cookie jar from signing in, and `DEVICE_TOKEN` is the token from pairing.

## All endpoints

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/health` | none | Is the backend up? |
| GET | `/api/care/me` | session | Who is signed in, and which care groups do they belong to |
| GET | `/api/care/sessions` | session | The family member's signed-in sessions, newest use first |
| DELETE | `/api/care/sessions/:sid` | session | Sign out one session |
| DELETE | `/api/care/sessions` | session | Sign out every other session |
| POST | `/api/care/groups` | session | Create a care group for one person |
| GET | `/api/care/groups/:id` | session | One care group: person, language, consent, medicines, paired phones |
| PATCH | `/api/care/groups/:id` | session | Change the person, language or consent |
| POST | `/api/care/groups/:id/medicines` | session | Add (or update) a medicine |
| DELETE | `/api/care/groups/:id/medicines/:mid` | session | Remove a medicine |
| POST | `/api/care/groups/:id/pairing-codes` | session | Make a one-time code to pair the person's phone |
| DELETE | `/api/care/groups/:id/devices/:did` | session | Revoke a paired phone |
| GET | `/api/care/groups/:id/doses` | session | The dose log, newest first (at most 500) |
| GET | `/api/care/groups/:id/alerts` | session | The alerts, newest first (at most 200) |
| GET | `/api/care/groups/:id/messages` | session | The conversation with the person: the latest 60 messages, oldest first |
| POST | `/api/care/groups/:id/messages` | session | Send a message to the person |
| POST | `/api/care/groups/:id/messages/read` | session | Mark the person's messages as read |
| POST | `/api/care/groups/:id/alerts/:aid/ack` | session | Acknowledge an alert |
| POST | `/api/device/pair` | none | Pair the person's phone with the family's code |
| GET | `/api/device/plan` | device | What the phone needs to run the dose dialogue: person, language, consent, medicines |
| POST | `/api/device/doses` | device | Record that a dose was taken |
| POST | `/api/device/alerts` | device | Raise an alert for the family |
| GET | `/api/device/messages` | device | The conversation with the family: the latest 60 messages, oldest first |
| POST | `/api/device/messages` | device | The person sends a message to the family |
| POST | `/api/device/messages/read` | device | Mark the family's messages as read |
| POST | `/api/device/medicines` | device | The person adds a medicine to their own list |
| GET | `/api/care/groups/:id/reminders` | session | The everyday reminders and what the person answered in the last three days |
| POST | `/api/care/groups/:id/reminders` | session | Add an everyday reminder |
| DELETE | `/api/care/groups/:id/reminders/:rid` | session | Remove an everyday reminder |
| GET | `/api/device/reminders` | device | The everyday reminders and the answers of the last three days |
| POST | `/api/device/reminders/:rid/mark` | device | The person answers a reminder: Done, or Not today |
| GET | `/api/care/groups/:id/events` | session | Live events for the family: a server-sent-events stream |
| GET | `/api/care/groups/:id/poll` | session | The same events by long polling |
| GET | `/api/device/events` | device | Live events for the person's phone: a server-sent-events stream |
| GET | `/api/device/poll` | device | The phone's events by long polling |
| GET | `/api/voice/status` | none | Is cloud speech or voice available? |
| POST | `/api/device/stt` | device | Turn one short spoken answer into text (cloud speech) |
| GET | `/api/care/groups/:id/voice` | session | The sentences Kaabil says to this person, and which have your recording |
| PUT | `/api/care/groups/:id/voice/:hash` | session | Save your recording of one sentence |
| GET | `/api/care/groups/:id/voice/:hash/audio` | session | Play back a saved recording (family) |
| DELETE | `/api/care/groups/:id/voice/:hash` | session | Delete one recording |
| DELETE | `/api/care/groups/:id/voice` | session | Delete all recordings of this group |
| GET | `/api/device/voice` | device | The recordings the phone may play, with the sentence each one says |
| GET | `/api/device/voice/:hash/audio` | device | Fetch a recording (phone) |
| POST | `/api/care/groups/:id/call` | session | Send a call message to the person's phone |
| POST | `/api/device/call` | device | Send a call message to the family |
| GET | `/api/care/groups/:id/ice` | session | Which servers to use to connect a call (family) |
| GET | `/api/device/ice` | device | Which servers to use to connect a call (phone) |
| POST | `/api/care/groups/:id/agent-call` | session | Ask the voice agent to phone the person now about one dose |
| GET | `/api/agent/today` | agent | Today's medicines, which doses are taken, and today's everyday reminders |
| POST | `/api/agent/family-messages` | agent | The family's unread messages, to read aloud |
| POST | `/api/agent/doses` | agent | Record the dose of this call (after a clear yes) |
| POST | `/api/agent/snooze` | agent | Ring the person again in 10 minutes |
| POST | `/api/agent/checkin` | agent | Tell the family how the person is (a check-in note) |
| POST | `/api/agent/alerts` | agent | Tell the family: emergency, missed dose, unwell or a possible scam |
| POST | `/api/agent/messages` | agent | Pass a message from the person to the family |
| POST | `/api/dev/remind-now` | dev | Send a 'remind now' event to the group's phones |
| GET | `/dev` | none | The plain test console (HTML) |

## Sign-in (Better Auth)

Family sign-in is [Better Auth](https://better-auth.com), mounted under `/api/auth/`. Its shapes are the library's; these are the ones the apps use. The library has more endpoints under the same prefix (organization management among them); treat the care-group routes above as the supported way to manage a group.

| Method | Path | Body | What it does |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | `{ "name": string, "email": string, "password": string (10 to 128 characters) }` | Creates the account and signs it in; sets the session cookie. |
| POST | `/api/auth/sign-in/email` | `{ "email": string, "password": string }` | Signs in; sets the session cookie. |
| POST | `/api/auth/sign-out` | `{}` | Ends the session on the server. |
| GET | `/api/auth/get-session` | `-` | The current session and user, or null. |
| POST | `/api/auth/change-password` | `{ "currentPassword": string, "newPassword": string, "revokeOtherSessions": true }` | Changes the password and signs out every other session. |
| POST | `/api/auth/delete-user` | `{ "password": string }` | Deletes the account. A care group only this account belongs to is deleted with it; the only owner of a group others belong to is refused (`LAST_OWNER`). |
| POST | `/api/auth/organization/invite-member` | `{ "email": string, "role": "member" | "viewer", "organizationId": groupId }` | Owner only. Makes an invitation valid for 7 days. No email is sent: the app shows a link to pass on. |
| GET | `/api/auth/organization/list-invitations?organizationId=` | `-` | The group's invitations. |
| POST | `/api/auth/organization/cancel-invitation` | `{ "invitationId": string }` | Owner only. The link stops working. |
| GET | `/api/auth/organization/get-invitation?id=` | `-` | One invitation, for its recipient (signed in with the invited email). |
| POST | `/api/auth/organization/accept-invitation` | `{ "invitationId": string }` | Joins the group with the invited role; the link stops working. |
| POST | `/api/auth/organization/reject-invitation` | `{ "invitationId": string }` | Declines the invitation. |
| GET | `/api/auth/organization/list-members?organizationId=` | `-` | The group's members with their roles. |
| POST | `/api/auth/organization/update-member-role` | `{ "memberId": string, "role": "owner" | "member" | "viewer", "organizationId": groupId }` | Owner only. A group always keeps an owner. |
| POST | `/api/auth/organization/remove-member` | `{ "memberIdOrEmail": string, "organizationId": groupId }` | Owner only. Their next request to the group is refused. |
| POST | `/api/auth/organization/leave` | `{ "organizationId": groupId }` | Leaves the group. The only owner cannot leave. |
| POST | `/api/auth/organization/delete` | `{ "organizationId": groupId }` | Owner only. Deletes the care group and all its data. |

## System

### `GET /api/health`

**Is the backend up?**

Who may call it: anyone.

Answers 200 only when the database answers too (it asks it a trivial question, waiting at most 2 seconds). The container health check uses it.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |
| `version` | string | yes |  |

Errors

| Status | When |
|---|---|
| 503 | The database is not answering (code `db_unavailable`) |

With curl

```bash
curl -s "$BASE/api/health"
```

With the typed client (`@kaabil/contract`)

```ts
client.health()
```

## Family: the account, the care group, medicines, pairing, doses and alerts

### `GET /api/care/me`

**Who is signed in, and which care groups do they belong to**

Who may call it: a signed-in family member (session cookie).

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `user` | object | yes | no other fields |
| `user.id` | string | yes |  |
| `user.name` | string | yes |  |
| `user.email` | string | yes |  |
| `groups` | array of object | yes |  |
| `groups[].id` | string | yes |  |
| `groups[].personName` | string | yes |  |
| `groups[].role` | one of "owner", "member", "viewer" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/me"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.me()
```

### `GET /api/care/sessions`

**The family member's signed-in sessions, newest use first**

Who may call it: a signed-in family member (session cookie).

Each session with when it was made and last used, the browser that made it, and which one is this one. Session tokens are never sent (Better Auth's own `/api/auth/list-sessions` would send them, so it is turned off).

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `sessions` | array of object | yes |  |
| `sessions[].id` | string | yes |  |
| `sessions[].createdAt` | number | yes |  |
| `sessions[].lastUsedAt` | number | yes |  |
| `sessions[].expiresAt` | number | yes |  |
| `sessions[].device` | string | yes |  |
| `sessions[].current` | boolean | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/sessions"
```

With the typed client (`@kaabil/contract`)

```ts
client.sessions.list()
```

### `DELETE /api/care/sessions/:sid`

**Sign out one session**

Who may call it: a signed-in family member (session cookie).

The session is ended on the server; its next request is refused. Ending the current one signs this browser out.

Path parameters

| Name | Meaning |
|---|---|
| `sid` | A session id from GET /api/care/sessions |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | No such session, or it belongs to someone else |
| 403 | The request did not come from the app: the Origin header is not an allowed one |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/sessions/$SID"
```

With the typed client (`@kaabil/contract`)

```ts
client.sessions.end(sessionId)
```

### `DELETE /api/care/sessions`

**Sign out every other session**

Who may call it: a signed-in family member (session cookie).

Keeps the current session and ends all the others, for example after a lost phone.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 403 | The request did not come from the app: the Origin header is not an allowed one |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/sessions"
```

With the typed client (`@kaabil/contract`)

```ts
client.sessions.endOthers()
```

### `POST /api/care/groups`

**Create a care group for one person**

Who may call it: a signed-in family member (session cookie).

The caller becomes its owner. A care group is one person and their family; every record belongs to exactly one. It is created through Better Auth's organization plugin, so roles and membership are the library's.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `personName` | string | yes | 1 to 60 characters |
| `address` | string | yes | up to 40 characters |
| `lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | yes | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |

Example

```json
{
  "personName": "Amma",
  "address": "అమ్మ",
  "lang": "te",
  "consent": {
    "missedDose": true,
    "emergency": true
  }
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `personName` | string | yes |  |
| `address` | string | yes |  |
| `lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | yes | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |
| `medicines` | array of object | yes |  |
| `medicines[].id` | string | yes | at least 1 character |
| `medicines[].name` | string | yes | 1 to 80 characters |
| `medicines[].strength` | string | yes | up to 20 characters |
| `medicines[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `devices` | array of object | yes |  |
| `devices[].id` | string | yes |  |
| `devices[].name` | string | yes |  |
| `devices[].createdAt` | number | yes |  |
| `devices[].lastSeenAt` | number,null | yes |  |
| `role` | one of "owner", "member", "viewer" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 409 | This person already looks after 10 care groups (code `too_many_groups`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"personName":"Amma","address":"అమ్మ","lang":"te","consent":{"missedDose":true,"emergency":true}}' "$BASE/api/care/groups"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.createGroup({ personName, address, lang, consent })
```

### `GET /api/care/groups/:id`

**One care group: person, language, consent, medicines, paired phones**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `personName` | string | yes |  |
| `address` | string | yes |  |
| `lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | yes | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |
| `medicines` | array of object | yes |  |
| `medicines[].id` | string | yes | at least 1 character |
| `medicines[].name` | string | yes | 1 to 80 characters |
| `medicines[].strength` | string | yes | up to 20 characters |
| `medicines[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `devices` | array of object | yes |  |
| `devices[].id` | string | yes |  |
| `devices[].name` | string | yes |  |
| `devices[].createdAt` | number | yes |  |
| `devices[].lastSeenAt` | number,null | yes |  |
| `role` | one of "owner", "member", "viewer" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.group(groupId)
```

### `PATCH /api/care/groups/:id`

**Change the person, language or consent**

Who may call it: a signed-in family member (session cookie).

Any field may be left out. Phones are told with a `plan` event, so they pick up the change at once.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `personName` | string | no | 1 to 60 characters |
| `address` | string | no | up to 40 characters |
| `lang` | string | no | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | no | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |

Example

```json
{
  "consent": {
    "missedDose": true,
    "emergency": false
  }
}
```

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `personName` | string | yes |  |
| `address` | string | yes |  |
| `lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | yes | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |
| `medicines` | array of object | yes |  |
| `medicines[].id` | string | yes | at least 1 character |
| `medicines[].name` | string | yes | 1 to 80 characters |
| `medicines[].strength` | string | yes | up to 20 characters |
| `medicines[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `devices` | array of object | yes |  |
| `devices[].id` | string | yes |  |
| `devices[].name` | string | yes |  |
| `devices[].createdAt` | number | yes |  |
| `devices[].lastSeenAt` | number,null | yes |  |
| `role` | one of "owner", "member", "viewer" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X PATCH -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"consent":{"missedDose":true,"emergency":false}}' "$BASE/api/care/groups/$GROUP_ID"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.updateGroup(groupId, { consent })
```

### `POST /api/care/groups/:id/medicines`

**Add (or update) a medicine**

Who may call it: a signed-in family member (session cookie).

Send the typed line the family writes (`Metformin 500, 1-0-1`: morning, noon, night; or `OD`, `BD`, `TDS`) or the fields. A line is read by the same parser the app uses and is refused with a plain message if it cannot be read. A medicine with the same name (ignoring case) is updated, and answers 200 instead of 201. Phones get a `plan` event.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `option 1` | object | no | send exactly one of the options |
| `line` | string | yes | 1 to 120 characters |
| `option 2` | object | no | send exactly one of the options |
| `name` | string | yes | 1 to 80 characters |
| `strength` | string | yes | up to 20 characters |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |

Example

```json
{
  "line": "Metformin 500, 1-0-1"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | at least 1 character |
| `name` | string | yes | 1 to 80 characters |
| `strength` | string | yes | up to 20 characters |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | The line cannot be read (code `invalid_medicine`, with the reason in `message`), or the body is invalid |
| 409 | The group already has 60 medicines and this one is new (code `too_many_medicines`). Updating an existing medicine is always allowed |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"line":"Metformin 500, 1-0-1"}' "$BASE/api/care/groups/$GROUP_ID/medicines"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.addMedicine(groupId, { line: 'Metformin 500, 1-0-1' })
```

### `DELETE /api/care/groups/:id/medicines/:mid`

**Remove a medicine**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `mid` | The medicine id |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 404 | No such medicine in this group |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/medicines/$MEDICINE_ID"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.removeMedicine(groupId, medicineId)
```

### `POST /api/care/groups/:id/pairing-codes`

**Make a one-time code to pair the person's phone**

Who may call it: a signed-in family member (session cookie).

Eight digits, valid 10 minutes, works once, one live code per group (a new code replaces an unused one). Only its hash is stored. The family member types it on the person's phone; the person never says or types it.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `code` | string | yes | matches `^\d{8}$` |
| `expiresAt` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/pairing-codes"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.createPairingCode(groupId)
```

### `DELETE /api/care/groups/:id/devices/:did`

**Revoke a paired phone**

Who may call it: a signed-in family member (session cookie).

The phone is refused on its next request, and its live streams close at the next check.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `did` | The device id, from the group's `devices` list |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 404 | No such phone, or it was already revoked |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/devices/$DEVICE_ID"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.revokeDevice(groupId, deviceId)
```

### `GET /api/care/groups/:id/doses`

**The dose log, newest first (at most 500)**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Query

| Name | Meaning |
|---|---|
| `since` | Optional. Epoch milliseconds: only doses at or after this time |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `doses` | array of object | yes |  |
| `doses[].slotId` | string | yes | 3 to 120 characters |
| `doses[].medicineId` | string | yes | at least 1 character |
| `doses[].atMs` | integer | yes | above 0 |
| `doses[].via` | one of "voice", "button" | yes |  |
| `doses[].id` | string | yes |  |
| `doses[].createdAt` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/doses"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.doses(groupId, since)
```

### `GET /api/care/groups/:id/alerts`

**The alerts, newest first (at most 200)**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `alerts` | array of object | yes |  |
| `alerts[].id` | string | yes |  |
| `alerts[].kind` | one of "missed_dose", "double_dose", "emergency", "medicine_added" | yes |  |
| `alerts[].slotId` | string | no |  |
| `alerts[].medicineId` | string | no |  |
| `alerts[].atMs` | number | yes |  |
| `alerts[].acknowledgedAt` | number,null | yes |  |
| `alerts[].delivery` | object | yes | no other fields |
| `alerts[].delivery.inApp` | one of "delivered", "failed" | yes |  |
| `alerts[].delivery.push` | "not set up in this prototype" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/alerts"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.alerts(groupId)
```

### `GET /api/care/groups/:id/messages`

**The conversation with the person: the latest 60 messages, oldest first**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `messages` | array of object | yes |  |
| `messages[].id` | string | yes |  |
| `messages[].from` | one of "family", "person" | yes |  |
| `messages[].by` | string | yes | up to 80 characters |
| `messages[].text` | string | yes | 1 to 300 characters |
| `messages[].at` | number | yes |  |
| `messages[].read` | boolean | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/messages"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.messages(groupId)
```

### `POST /api/care/groups/:id/messages`

**Send a message to the person**

Who may call it: a signed-in family member (session cookie).

Short text (up to 300 characters). It is shown as text on the person's phone and sent to the other family members live as a `message` event. The group keeps its last 200 messages. A viewer can read but not send.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `text` | string | yes | 1 to 300 characters |

Example

```json
{
  "text": "Did you take your tablet?"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `from` | one of "family", "person" | yes |  |
| `by` | string | yes | up to 80 characters |
| `text` | string | yes | 1 to 300 characters |
| `at` | number | yes |  |
| `read` | boolean | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 429 | More than 20 messages in a minute from this person (`rate_limited`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"text":"Did you take your tablet?"}' "$BASE/api/care/groups/$GROUP_ID/messages"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.sendMessage(groupId, text)
```

### `POST /api/care/groups/:id/messages/read`

**Mark the person's messages as read**

Who may call it: a signed-in family member (session cookie).

The person sees them as "seen". Only messages the person wrote are marked.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/messages/read"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.markMessagesRead(groupId)
```

### `POST /api/care/groups/:id/alerts/:aid/ack`

**Acknowledge an alert**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `aid` | The alert id |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `kind` | one of "missed_dose", "double_dose", "emergency", "medicine_added" | yes |  |
| `slotId` | string | no |  |
| `medicineId` | string | no |  |
| `atMs` | number | yes |  |
| `acknowledgedAt` | number,null | yes |  |
| `delivery` | object | yes | no other fields |
| `delivery.inApp` | one of "delivered", "failed" | yes |  |
| `delivery.push` | "not set up in this prototype" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 404 | No such alert in this group |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/alerts/$ALERT_ID/ack"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.acknowledge(groupId, alertId)
```

### `GET /api/care/groups/:id/reminders`

**The everyday reminders and what the person answered in the last three days**

Who may call it: a signed-in family member (session cookie).

Everyday reminders are small things beyond medicines: a walk, water, a meal, an appointment, a bill. `marks` holds the person's answers (Done, or Not today) by reminder, local day and time; the screens show today's.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `reminders` | array of object | yes |  |
| `reminders[].id` | string | yes |  |
| `reminders[].title` | string | yes | 1 to 60 characters |
| `reminders[].kind` | one of "walk", "water", "meal", "appointment", "bill", "other" | yes |  |
| `reminders[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `reminders[].date` | string or null | yes |  |
| `reminders[].note` | string | yes | up to 120 characters |
| `marks` | array of object | yes |  |
| `marks[].reminderId` | string | yes |  |
| `marks[].day` | string | yes | matches `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` |
| `marks[].time` | string | yes | matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `marks[].status` | one of "done", "skipped" | yes |  |
| `marks[].at` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/reminders"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.reminders(groupId)
```

### `POST /api/care/groups/:id/reminders`

**Add an everyday reminder**

Who may call it: a signed-in family member (session cookie).

A title (up to 60 characters), a kind (`walk`, `water`, `meal`, `appointment`, `bill`, `other`), one to six times (`HH:MM`), an optional `date` (`YYYY-MM-DD`) for a one-off such as a doctor's visit (leave it out or null for every day) and an optional note (up to 120 characters). Phones get a `reminder` event. A group keeps up to 30.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `title` | string | yes | 1 to 60 characters |
| `kind` | one of "walk", "water", "meal", "appointment", "bill", "other" | yes |  |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `date` | string or null | no |  |
| `note` | string | no | up to 120 characters |

Example

```json
{
  "title": "Evening walk",
  "kind": "walk",
  "times": [
    "17:00"
  ],
  "note": "15 minutes"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `title` | string | yes | 1 to 60 characters |
| `kind` | one of "walk", "water", "meal", "appointment", "bill", "other" | yes |  |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `date` | string or null | yes |  |
| `note` | string | yes | up to 120 characters |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 409 | The group already has 30 reminders (code `too_many_reminders`) |
| 429 | More than 20 changes in a minute from this person (`rate_limited`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"title":"Evening walk","kind":"walk","times":["17:00"],"note":"15 minutes"}' "$BASE/api/care/groups/$GROUP_ID/reminders"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.addReminder(groupId, { title: 'Evening walk', kind: 'walk', times: ['17:00'] })
```

### `DELETE /api/care/groups/:id/reminders/:rid`

**Remove an everyday reminder**

Who may call it: a signed-in family member (session cookie).

Its answers go with it. Phones get a `reminder` event.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `rid` | The reminder id |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |
| 404 | No such reminder in this group |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/reminders/$RID"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.removeReminder(groupId, reminderId)
```

## The person's phone

### `POST /api/device/pair`

**Pair the person's phone with the family's code**

Who may call it: anyone.

No other credential is needed: the code is the proof. The answer carries a long random device token, shown once; keep it on the phone and send it as `Authorization: Bearer <token>`. Only its hash is stored. A wrong, used or expired code all give the same 400, so a guess learns nothing. Limited to 10 tries a minute per address.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `code` | string | yes | matches `^\d{8}$` |
| `deviceName` | string | yes | 1 to 40 characters |

Example

```json
{
  "code": "12345678",
  "deviceName": "Amma phone"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `deviceToken` | string | yes | at least 32 characters |
| `groupId` | string | yes |  |

Errors

| Status | When |
|---|---|
| 400 | The code is wrong, used or expired (code `invalid_code`), or the body is invalid |
| 409 | The group already has 10 paired phones (code `too_many_phones`). The code is not used up: remove a phone and it works |
| 429 | More than 10 tries a minute from this address |

With curl

```bash
curl -s -X POST -H "Content-Type: application/json" -d '{"code":"12345678","deviceName":"Amma phone"}' "$BASE/api/device/pair"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.pair(code, deviceName)   // keeps the token for later calls
```

### `GET /api/device/plan`

**What the phone needs to run the dose dialogue: person, language, consent, medicines**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Medicine ids are the server's; the phone uses them in slot ids (`medicineId|YYYY-MM-DD|HH:MM`).

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `groupId` | string | yes |  |
| `person` | object | yes | no other fields |
| `person.name` | string | yes | 1 to 60 characters |
| `person.address` | string | yes | up to 40 characters |
| `lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `consent` | object | yes | no other fields |
| `consent.missedDose` | boolean | yes |  |
| `consent.emergency` | boolean | yes |  |
| `medicines` | array of object | yes |  |
| `medicines[].id` | string | yes | at least 1 character |
| `medicines[].name` | string | yes | 1 to 80 characters |
| `medicines[].strength` | string | yes | up to 20 characters |
| `medicines[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/plan"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.plan()
```

### `POST /api/device/doses`

**Record that a dose was taken**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Idempotent: one record per slot. The first call answers 201 and tells the family live; a retry answers 200 with the same record and changes nothing. The medicine must be on the phone's plan and the slot must belong to it.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `slotId` | string | yes | 3 to 120 characters |
| `medicineId` | string | yes | at least 1 character |
| `atMs` | integer | yes | above 0 |
| `via` | one of "voice", "button" | yes |  |

Example

```json
{
  "slotId": "MEDICINE_ID|2026-11-28|08:00",
  "medicineId": "MEDICINE_ID",
  "atMs": 1795800000000,
  "via": "voice"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `slotId` | string | yes | 3 to 120 characters |
| `medicineId` | string | yes | at least 1 character |
| `atMs` | integer | yes | above 0 |
| `via` | one of "voice", "button" | yes |  |
| `id` | string | yes |  |
| `createdAt` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The medicine is not on this phone's plan (`unknown_medicine`), the slot does not belong to the medicine (`invalid_slot`), the time is more than 24 hours ahead of the server (`invalid_time`), or the body is invalid |
| 429 | More than 30 doses in a minute from this phone (`rate_limited`); the phone tries again |
| 413 | The body is larger than allowed |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"slotId":"MEDICINE_ID|2026-11-28|08:00","medicineId":"MEDICINE_ID","atMs":1795800000000,"via":"voice"}' "$BASE/api/device/doses"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.postDose({ slotId, medicineId, atMs, via })
```

### `POST /api/device/alerts`

**Raise an alert for the family**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Kinds: `missed_dose`, `double_dose`, `emergency`. `missed_dose` and `emergency` are created only if the family consented; the answer says why not (`created: false`, `reason: no_consent`). A missed or repeated-dose alert is unique per slot (`reason: duplicate` on a retry); every emergency is recorded. Answers 201 when created, 200 otherwise.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `kind` | one of "missed_dose", "double_dose", "emergency" | yes |  |
| `slotId` | string | no | up to 120 characters |
| `medicineId` | string | no |  |
| `atMs` | integer | yes | above 0 |

Example

```json
{
  "kind": "emergency",
  "atMs": 1795800000000
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `option 1` | object | no | send exactly one of the options |
| `created` | true | yes |  |
| `alert` | object | yes | no other fields |
| `alert.id` | string | yes |  |
| `alert.kind` | one of "missed_dose", "double_dose", "emergency", "medicine_added" | yes |  |
| `alert.slotId` | string | no |  |
| `alert.medicineId` | string | no |  |
| `alert.atMs` | number | yes |  |
| `alert.acknowledgedAt` | number,null | yes |  |
| `alert.delivery` | object | yes | no other fields |
| `alert.delivery.inApp` | one of "delivered", "failed" | yes |  |
| `alert.delivery.push` | "not set up in this prototype" | yes |  |
| `option 2` | object | no | send exactly one of the options |
| `created` | false | yes |  |
| `reason` | one of "no_consent", "duplicate" | yes |  |
| `alert` | object | no | no other fields |
| `alert.id` | string | yes |  |
| `alert.kind` | one of "missed_dose", "double_dose", "emergency", "medicine_added" | yes |  |
| `alert.slotId` | string | no |  |
| `alert.medicineId` | string | no |  |
| `alert.atMs` | number | yes |  |
| `alert.acknowledgedAt` | number,null | yes |  |
| `alert.delivery` | object | yes | no other fields |
| `alert.delivery.inApp` | one of "delivered", "failed" | yes |  |
| `alert.delivery.push` | "not set up in this prototype" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The time is more than 24 hours ahead of the server (`invalid_time`), or the body is invalid |
| 429 | More than 10 alerts in a minute from this phone (`rate_limited`); the phone tries again |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"kind":"emergency","atMs":1795800000000}' "$BASE/api/device/alerts"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.postAlert({ kind, atMs })
```

### `GET /api/device/messages`

**The conversation with the family: the latest 60 messages, oldest first**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `messages` | array of object | yes |  |
| `messages[].id` | string | yes |  |
| `messages[].from` | one of "family", "person" | yes |  |
| `messages[].by` | string | yes | up to 80 characters |
| `messages[].text` | string | yes | 1 to 300 characters |
| `messages[].at` | number | yes |  |
| `messages[].read` | boolean | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/messages"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.messages()
```

### `POST /api/device/messages`

**The person sends a message to the family**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Short text (up to 300 characters), by voice, typing or a quick reply: the phone puts it in the box and the person presses Send. The family sees it live as a `message` event. It never changes a plan, an alert or a dose.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `text` | string | yes | 1 to 300 characters |

Example

```json
{
  "text": "I am fine"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes |  |
| `from` | one of "family", "person" | yes |  |
| `by` | string | yes | up to 80 characters |
| `text` | string | yes | 1 to 300 characters |
| `at` | number | yes |  |
| `read` | boolean | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The text is empty, longer than 300 characters or invalid (`invalid_body`) |
| 429 | More than 10 messages in a minute from this phone (`rate_limited`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"text":"I am fine"}' "$BASE/api/device/messages"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.sendMessage(text)
```

### `POST /api/device/messages/read`

**Mark the family's messages as read**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

The family sees them as "seen". Only messages the family wrote are marked.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/messages/read"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.markMessagesRead()
```

### `POST /api/device/medicines`

**The person adds a medicine to their own list**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

The same body as the family's add: the typed line (`Aspirin 75, OD`) or the fields. The server saves it exactly as when the family adds it, sends the new plan to every screen, and tells the family with a `medicine_added` alert (every add or change is a new alert). A medicine with the same name is updated. The person cannot remove a medicine or change the alert switches; the family keeps those.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `option 1` | object | no | send exactly one of the options |
| `line` | string | yes | 1 to 120 characters |
| `option 2` | object | no | send exactly one of the options |
| `name` | string | yes | 1 to 80 characters |
| `strength` | string | yes | up to 20 characters |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |

Example

```json
{
  "line": "Aspirin 75, OD"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | at least 1 character |
| `name` | string | yes | 1 to 80 characters |
| `strength` | string | yes | up to 20 characters |
| `times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The line cannot be read (code `invalid_medicine`, with the reason in `message`), or the body is invalid |
| 409 | The group already has 60 medicines and this one is new (code `too_many_medicines`) |
| 429 | More than 10 medicines in a minute from this phone (`rate_limited`); the phone tries again |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"line":"Aspirin 75, OD"}' "$BASE/api/device/medicines"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.addMedicine({ line })
```

### `GET /api/device/reminders`

**The everyday reminders and the answers of the last three days**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

The same list the family sees. The phone works out what is due from its own clock.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `reminders` | array of object | yes |  |
| `reminders[].id` | string | yes |  |
| `reminders[].title` | string | yes | 1 to 60 characters |
| `reminders[].kind` | one of "walk", "water", "meal", "appointment", "bill", "other" | yes |  |
| `reminders[].times` | array of string | yes | 1 to 6 items. each item: matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `reminders[].date` | string or null | yes |  |
| `reminders[].note` | string | yes | up to 120 characters |
| `marks` | array of object | yes |  |
| `marks[].reminderId` | string | yes |  |
| `marks[].day` | string | yes | matches `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` |
| `marks[].time` | string | yes | matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `marks[].status` | one of "done", "skipped" | yes |  |
| `marks[].at` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/reminders"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.reminders()
```

### `POST /api/device/reminders/:rid/mark`

**The person answers a reminder: Done, or Not today**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

One answer for each reminder, local day and time: answering again keeps the first answer and returns it (still 201 the first time, 200 after). The family sees it live as a `reminder` event. It raises no alert: Not today is a choice, never a problem. `day` must be within a day of the server's date.

Path parameters

| Name | Meaning |
|---|---|
| `rid` | The reminder id |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `day` | string | yes | matches `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` |
| `time` | string | yes | matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `status` | one of "done", "skipped" | yes |  |

Example

```json
{
  "day": "2026-11-30",
  "time": "17:00",
  "status": "done"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `reminderId` | string | yes |  |
| `day` | string | yes | matches `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` |
| `time` | string | yes | matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `status` | one of "done", "skipped" | yes |  |
| `at` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The body is invalid, the time is not one of the reminder's times, or the day is not today (`invalid_mark`) |
| 404 | No such reminder in this group |
| 429 | More than 30 answers in a minute from this phone (`rate_limited`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"day":"2026-11-30","time":"17:00","status":"done"}' "$BASE/api/device/reminders/$RID/mark"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.markReminder(reminderId, { day, time, status: 'done' })
```

## Live events: streams and long polling

### `GET /api/care/groups/:id/events`

**Live events for the family: a server-sent-events stream**

Who may call it: a signed-in family member (session cookie).

Each frame is `data: {json}` followed by a blank line. Types: `dose`, `alert`, `plan`, `device`, `voice`, `ping` (every 15 seconds). The server sends a `ping` the moment the stream opens. The stream closes at the next check if the session or the membership ends. Some proxies hold streams back (a Cloudflare quick tunnel does): then use the poll endpoint, or the client in `@kaabil/contract`, which switches by itself.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

A stream of events (see `ServerEvent`) (`text/event-stream`).

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 429 | 20 streams are already open for this family (code `too_many_streams`). The client retries by itself |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/events"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.events(groupId, { onEvent })   // opens the stream, and polls by itself if it is held back
```

### `GET /api/care/groups/:id/poll`

**The same events by long polling**

Who may call it: a signed-in family member (session cookie).

Ask what happened after event id `after`; the answer waits up to `wait` milliseconds for news. Without `after` the answer has no events and `last` is where to start. Keep the newest `last` and send it as `after` next time. The server keeps the last 100 events per group.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Query

| Name | Meaning |
|---|---|
| `after` | The id of the last event seen. Leave out to get the starting point |
| `wait` | Milliseconds to wait for news, 0 to 10000. Default 0 |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `events` | array of object | yes |  |
| `events[].id` | integer | yes | at least 0 |
| `events[].event` | one of the events `dose`, `alert`, `plan`, `device`, `remind`, `voice`, `message`, `reminder`, `call`, `ping` | yes |  |
| `last` | integer | yes | at least 0 |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/poll"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.events(groupId, { onEvent })   // the same call: it falls back to this endpoint by itself
```

### `GET /api/device/events`

**Live events for the person's phone: a server-sent-events stream**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Types: `plan` (the plan changed), `remind` (start a reminder now: from the developer console), `voice` (the family's recordings changed), `ping`. Send the device token in the `Authorization` header (so use `fetch`, not `EventSource`, which cannot set headers).

Success: **200**

A stream of events (`text/event-stream`).

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 429 | 20 streams are already open for the phones of this group (code `too_many_streams`). The client retries by itself |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/events"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.events({ onEvent })
```

### `GET /api/device/poll`

**The phone's events by long polling**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Same as the family poll, for the person's phone.

Query

| Name | Meaning |
|---|---|
| `after` | The id of the last event seen. Leave out to get the starting point |
| `wait` | Milliseconds to wait for news, 0 to 10000. Default 0 |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `events` | array of object | yes |  |
| `events[].id` | integer | yes | at least 0 |
| `events[].event` | one of the events `dose`, `alert`, `plan`, `device`, `remind`, `voice`, `message`, `reminder`, `call`, `ping` | yes |  |
| `last` | integer | yes | at least 0 |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/poll"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.events({ onEvent })   // falls back to this endpoint by itself
```

## Voice: custom voice recordings, and cloud voice status

### `GET /api/voice/status`

**Is cloud speech or voice available?**

Who may call it: anyone.

`stt` is `ready` when at least one speech provider is set up on the server, else `key not set`. `providers` lists the ones that are set up, in the order they are tried, never a key. `tts` is `key not set`: cloud voice is not wired. See `docs/api/voice.md`.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `stt` | one of "ready", "key not set" | yes |  |
| `tts` | one of "ready", "key not set" | yes |  |
| `providers` | array of one of "sarvam", "custom", "openai" | no |  |

With curl

```bash
curl -s "$BASE/api/voice/status"
```

With the typed client (`@kaabil/contract`)

```ts
client.voice.status()
```

### `POST /api/device/stt`

**Turn one short spoken answer into text (cloud speech)**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

The body is the audio itself, up to 1.5 MB, one short answer (a few seconds). Needs the header `x-speech-consent: yes`: the app has asked and the person (or family) agreed that this audio goes to a speech provider. The server tries its providers in order (Sarvam, then a speech service of our own if set, OpenAI only as the last resort) and returns **text only**: Kaabil's word rules decide what it means, never the provider. The audio is not stored and not logged. Limits: 12 calls a minute and a daily cap per phone, and a daily cap for the server.

Query

| Name | Meaning |
|---|---|
| `lang` | One of te, en, hi, ta, kn, ml, bn |

Headers to send

| Header | Value |
|---|---|
| `x-speech-consent` | `yes` |
| `content-type` | `audio/wav` |

Request body

The audio bytes (`audio/wav (or webm, ogg, mp4, mpeg)`).

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `text` | string | yes |  |
| `provider` | one of "sarvam", "custom", "openai" | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | No consent (`consent_required`), an unknown language (`invalid_lang`), empty or too short audio (`too_short`), or bytes that are not the audio they claim to be (`not_audio`: the first bytes must match the type, so junk never reaches a paid provider) |
| 413 | Over 1.5 MB |
| 415 | An audio type that is not accepted (`unsupported_audio`) |
| 429 | Too many calls a minute (`rate_limited`) or the daily cap is reached (`speech_limit`) |
| 502 | Every provider failed or was too slow (`speech_unavailable`): use the buttons or type |
| 503 | No speech provider is set up on this server (`speech_not_configured`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "x-speech-consent: yes" -H "content-type: audio/wav" --data-binary @clip.wav "$BASE/api/device/stt"
```

With the typed client (`@kaabil/contract`)

```ts
client.voice.stt(audio, lang, { consented: true })
```

### `GET /api/care/groups/:id/voice`

**The sentences Kaabil says to this person, and which have your recording**

Who may call it: a signed-in family member (session cookie).

Custom voice. Every fixed message, with the person's name and the medicines filled in, each with a `textHash` (its name for upload and delete) and `clip` (null when there is no recording).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `sentences` | array of object | yes |  |
| `sentences[].key` | one of "remind", "confirm_log", "logged", "snooze", "already_logged", "not_logged", "clarify", "escalated", "emergency", "buttons", "help", "stopped" | yes |  |
| `sentences[].lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `sentences[].text` | string | yes |  |
| `sentences[].textHash` | string | yes | matches `^[0-9a-f]{16}$` |
| `sentences[].medicineName` | string | no |  |
| `sentences[].clip` | object or null | yes |  |
| `maxBytes` | number | yes |  |
| `maxSeconds` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/voice"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.voice(groupId)
```

### `PUT /api/care/groups/:id/voice/:hash`

**Save your recording of one sentence**

Who may call it: a signed-in family member (session cookie).

The body is the audio itself. Needs the header `x-voice-consent: yes`: the person recording agrees it is stored and played to the person. Accepted types: `audio/wav`, `audio/x-wav`, `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, and the first bytes must match the type. 200 bytes to 1.5 MB. Only a sentence in the list above can be recorded. Replaces an earlier recording. In the browser, process it first (`processRecording` in `@kaabil/voice`: trim, even out, mono 16 kHz WAV).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `hash` | The sentence's `textHash` |

Headers to send

| Header | Value |
|---|---|
| `x-voice-consent` | `yes` |
| `content-type` | `audio/wav` |

Request body

The audio bytes (`audio/wav (or another accepted type)`).

Success: **204**

No body.

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | No consent (`consent_required`), empty or too short (`too_short`), or not the audio it claims (`not_audio`) |
| 404 | Kaabil does not say that sentence to this person |
| 413 | Over 1.5 MB |
| 415 | An audio type that is not accepted (`unsupported_audio`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X PUT -b cookies.txt -H "Origin: $BASE" -H "x-voice-consent: yes" -H "content-type: audio/wav" --data-binary @clip.wav "$BASE/api/care/groups/$GROUP_ID/voice/$TEXT_HASH"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.uploadClip(groupId, textHash, audioBlob, true)
```

### `GET /api/care/groups/:id/voice/:hash/audio`

**Play back a saved recording (family)**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `hash` | The sentence's `textHash` |

Success: **200**

The audio, with its stored type and `nosniff` (`audio/*`).

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 404 | No such recording |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/voice/$TEXT_HASH/audio"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.clipAudio(groupId, textHash)
```

### `DELETE /api/care/groups/:id/voice/:hash`

**Delete one recording**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |
| `hash` | The sentence's `textHash` |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 404 | No such recording |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/voice/$TEXT_HASH"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.deleteClip(groupId, textHash)
```

### `DELETE /api/care/groups/:id/voice`

**Delete all recordings of this group**

Who may call it: a signed-in family member (session cookie).

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X DELETE -b cookies.txt -H "Origin: $BASE" "$BASE/api/care/groups/$GROUP_ID/voice"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.deleteAllClips(groupId)
```

### `GET /api/device/voice`

**The recordings the phone may play, with the sentence each one says**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Only recordings whose sentence Kaabil still says (a renamed medicine retires its old recording). The phone plays a recording only when it is about to say exactly that sentence.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `clips` | array of object | yes |  |
| `clips[].lang` | string | yes | A registered language code, for example te (Telugu) or en (English) |
| `clips[].text` | string | yes |  |
| `clips[].textHash` | string | yes | matches `^[0-9a-f]{16}$` |
| `clips[].contentType` | string | yes |  |
| `clips[].size` | number | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/voice"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.voiceClips()
```

### `GET /api/device/voice/:hash/audio`

**Fetch a recording (phone)**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Path parameters

| Name | Meaning |
|---|---|
| `hash` | The recording's `textHash`, from the list above |

Success: **200**

The audio, with its stored type and `nosniff` (`audio/*`).

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 404 | No such recording, or its sentence is no longer said |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/voice/$TEXT_HASH/audio"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.clipAudio(textHash)
```

## Calls

### `POST /api/care/groups/:id/call`

**Send a call message to the person's phone**

Who may call it: a signed-in family member (session cookie).

Voice and video calls go directly between the two phones (WebRTC); this server only carries the setup messages. The body is one signal: `ring`, `accept`, `decline`, `offer`, `answer`, `ice` or `hangup`, with a `callId` (8 to 64 letters, digits or dashes, the same for the whole call) and `from` (it must match who is sending). The other side receives it as a live `call` event. Limits: 300 messages a minute and 6 `ring`s in 5 minutes for each care group.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `option 1` | object | no | send exactly one of the options |
| `kind` | "ring" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `withVideo` | boolean | yes |  |
| `option 2` | object | no | send exactly one of the options |
| `kind` | "accept" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `option 3` | object | no | send exactly one of the options |
| `kind` | "decline" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `reason` | one of "declined", "busy" | yes |  |
| `option 4` | object | no | send exactly one of the options |
| `kind` | "offer" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `sdp` | string | yes | 1 to 20000 characters |
| `option 5` | object | no | send exactly one of the options |
| `kind` | "answer" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `sdp` | string | yes | 1 to 20000 characters |
| `option 6` | object | no | send exactly one of the options |
| `kind` | "ice" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `candidate` | object or null | yes |  |
| `option 7` | object | no | send exactly one of the options |
| `kind` | "hangup" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |

Example

```json
{
  "kind": "ring",
  "callId": "call-4f7a9c21",
  "from": "family",
  "withVideo": false
}
```

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 400 | `from` is not `family` (`wrong_sender`) |
| 409 | A `ring` when no phone is paired (`no_phone`) |
| 429 | Too many messages (`rate_limited`) or too many calls (`too_many_calls`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"kind":"ring","callId":"call-4f7a9c21","from":"family","withVideo":false}' "$BASE/api/care/groups/$GROUP_ID/call"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.sendCallSignal(groupId, { kind: 'ring', callId, from: 'family', withVideo: false })
```

### `POST /api/device/call`

**Send a call message to the family**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

Voice and video calls go directly between the two phones (WebRTC); this server only carries the setup messages. The body is one signal: `ring`, `accept`, `decline`, `offer`, `answer`, `ice` or `hangup`, with a `callId` (8 to 64 letters, digits or dashes, the same for the whole call) and `from` (it must match who is sending). The other side receives it as a live `call` event. Limits: 300 messages a minute and 6 `ring`s in 5 minutes for each care group.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `option 1` | object | no | send exactly one of the options |
| `kind` | "ring" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `withVideo` | boolean | yes |  |
| `option 2` | object | no | send exactly one of the options |
| `kind` | "accept" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `option 3` | object | no | send exactly one of the options |
| `kind` | "decline" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `reason` | one of "declined", "busy" | yes |  |
| `option 4` | object | no | send exactly one of the options |
| `kind` | "offer" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `sdp` | string | yes | 1 to 20000 characters |
| `option 5` | object | no | send exactly one of the options |
| `kind` | "answer" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `sdp` | string | yes | 1 to 20000 characters |
| `option 6` | object | no | send exactly one of the options |
| `kind` | "ice" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |
| `candidate` | object or null | yes |  |
| `option 7` | object | no | send exactly one of the options |
| `kind` | "hangup" | yes |  |
| `callId` | string | yes | matches `^[A-Za-z0-9-]{8,64}$` |
| `from` | one of "person", "family" | yes |  |

Example

```json
{
  "kind": "ring",
  "callId": "call-8b21d3e0",
  "from": "person",
  "withVideo": false
}
```

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 400 | `from` is not `person` (`wrong_sender`) |
| 429 | Too many messages (`rate_limited`) or too many calls (`too_many_calls`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $DEVICE_TOKEN" -H "Content-Type: application/json" -d '{"kind":"ring","callId":"call-8b21d3e0","from":"person","withVideo":false}' "$BASE/api/device/call"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.sendCallSignal({ kind: 'accept', callId, from: 'person' })
```

### `GET /api/care/groups/:id/ice`

**Which servers to use to connect a call (family)**

Who may call it: a signed-in family member (session cookie).

Pass the answer as `iceServers` to `RTCPeerConnection`. Always a public STUN server. When a Cloudflare Realtime TURN key is configured (`CF_TURN_KEY_ID`, `CF_TURN_API_TOKEN`), short-lived relay credentials are added so a call still connects when a network blocks the direct path. If the relay cannot be reached the answer is STUN only. Never cached.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `iceServers` | array of object | yes |  |
| `iceServers[].urls` | array of string | yes | 1 to 12 items. each item: up to 200 characters |
| `iceServers[].username` | string | no | up to 500 characters |
| `iceServers[].credential` | string | no | up to 500 characters |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |

With curl

```bash
curl -s -b cookies.txt "$BASE/api/care/groups/$GROUP_ID/ice"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.iceServers(groupId)
```

### `GET /api/device/ice`

**Which servers to use to connect a call (phone)**

Who may call it: the person's paired phone (`Authorization: Bearer <device token>`).

The same answer as the family's. Pass it as `iceServers` to `RTCPeerConnection`.

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `iceServers` | array of object | yes |  |
| `iceServers[].urls` | array of string | yes | 1 to 12 items. each item: up to 200 characters |
| `iceServers[].username` | string | no | up to 500 characters |
| `iceServers[].credential` | string | no | up to 500 characters |

Errors

| Status | When |
|---|---|
| 401 | The device token is missing, malformed, revoked or unknown |

With curl

```bash
curl -s -H "Authorization: Bearer $DEVICE_TOKEN" "$BASE/api/device/ice"
```

With the typed client (`@kaabil/contract`)

```ts
client.device.iceServers()
```

## Voice agent: Sarvam phones the person, and its tools

### `POST /api/care/groups/:id/agent-call`

**Ask the voice agent to phone the person now about one dose**

Who may call it: a signed-in family member (session cookie).

Sarvam's voice agent rings the number given, reminds the person of this dose in their language, and can record it after a clear yes, snooze it, take a message or tell the family. The number is passed to Sarvam for this call and not stored by Kaabil. Needs the agent settings on the server (`SARVAM_AGENT_*`); without them the answer is 503 `not_set_up`. At most 3 calls in 10 minutes per care group.

Path parameters

| Name | Meaning |
|---|---|
| `id` | The care group id: from POST /api/care/groups or GET /api/care/me |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `medicineId` | string | yes | at least 1 character |
| `time` | string | yes | matches `^([01]\d|2[0-3]):[0-5]\d$` |
| `phoneNumber` | string | yes | matches `^\+[1-9]\d{7,14}$` |

Example

```json
{
  "medicineId": "MEDICINE_ID",
  "time": "08:00",
  "phoneNumber": "+910000000000"
}
```

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `attemptId` | string | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 400 | The medicine is not due at that time (`unknown_slot`) |
| 429 | Called too often (`rate_limited`) |
| 502 | Sarvam did not place the call (`call_failed`) |
| 503 | The voice agent is not set up on this server (`not_set_up`) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |
| 403 | The caller is a viewer in this group: viewers only read (code `read_only`) |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"medicineId":"MEDICINE_ID","time":"08:00","phoneNumber":"+910000000000"}' "$BASE/api/care/groups/$GROUP_ID/agent-call"
```

With the typed client (`@kaabil/contract`)

```ts
client.family.agentCall(groupId, medicineId, '08:00', '+910000000000')
```

### `GET /api/agent/today`

**Today's medicines, which doses are taken, and today's everyday reminders**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. `thisDoseTaken` is true when the call's dose is already recorded, so the agent says so and never suggests another tablet. Reminders are those for every day and for today.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `thisDoseTaken` | boolean | yes |  |
| `medicines` | array of object | yes |  |
| `medicines[].name` | string | yes |  |
| `medicines[].strength` | string | yes |  |
| `medicines[].times` | array of string | yes |  |
| `medicines[].takenAt` | array of string | yes |  |
| `reminders` | array of object | yes |  |
| `reminders[].title` | string | yes |  |
| `reminders[].times` | array of string | yes |  |
| `reminders[].note` | string | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |

With curl

```bash
curl -s -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" "$BASE/api/agent/today"
```

### `POST /api/agent/family-messages`

**The family's unread messages, to read aloud**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. Oldest first. Returning them marks them read, as when the person opens them on the phone.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `messages` | array of object | yes |  |
| `messages[].by` | string | yes |  |
| `messages[].text` | string | yes |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" "$BASE/api/agent/family-messages"
```

### `POST /api/agent/doses`

**Record the dose of this call (after a clear yes)**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. Saves the dose as taken by voice. A second call for the same slot changes nothing and answers `already_recorded`.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | one of "recorded", "already_recorded", "snoozed", "not_snoozed", "logged", "family_notified", "not_sent", "message_sent" | yes |  |
| `nextInMinutes` | number | no |  |
| `reason` | string | no |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" "$BASE/api/agent/doses"
```

### `POST /api/agent/snooze`

**Ring the person again in 10 minutes**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. At most 3 snoozes per dose; after that the answer is `not_snoozed` and the missed-dose check takes over. A server restart forgets a pending re-call.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | one of "recorded", "already_recorded", "snoozed", "not_snoozed", "logged", "family_notified", "not_sent", "message_sent" | yes |  |
| `nextInMinutes` | number | no |  |
| `reason` | string | no |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" "$BASE/api/agent/snooze"
```

### `POST /api/agent/checkin`

**Tell the family how the person is (a check-in note)**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. The note appears in the family's conversation, from "Kaabil (phone call)".

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `note` | string | yes | 1 to 280 characters |

Example

```json
{
  "note": "Feeling fine, has had breakfast"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | one of "recorded", "already_recorded", "snoozed", "not_snoozed", "logged", "family_notified", "not_sent", "message_sent" | yes |  |
| `nextInMinutes` | number | no |  |
| `reason` | string | no |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" -H "Content-Type: application/json" -d '{"note":"Feeling fine, has had breakfast"}' "$BASE/api/agent/checkin"
```

### `POST /api/agent/alerts`

**Tell the family: emergency, missed dose, unwell or a possible scam**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. `emergency` and `missed_dose` raise the same alerts as the phone (and need the same consent from the family; without it the answer is `not_sent`). `unwell` and `scam_alert` arrive as a message in the family's conversation.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `reason` | one of "emergency", "missed_dose", "unwell", "scam_alert" | yes |  |
| `note` | string | no | 1 to 280 characters |

Example

```json
{
  "reason": "unwell",
  "note": "Says her knee hurts today"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | one of "recorded", "already_recorded", "snoozed", "not_snoozed", "logged", "family_notified", "not_sent", "message_sent" | yes |  |
| `nextInMinutes` | number | no |  |
| `reason` | string | no |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" -H "Content-Type: application/json" -d '{"reason":"unwell","note":"Says her knee hurts today"}' "$BASE/api/agent/alerts"
```

### `POST /api/agent/messages`

**Pass a message from the person to the family**

Who may call it: the Sarvam voice agent (`Authorization: Bearer <SARVAM_AGENT_TOOL_TOKEN>`), during a call Kaabil placed.

The Sarvam voice agent calls this as a tool during a phone call that Kaabil placed. It sends the agent token and the call reference it was given at the start of the call; the reference fixes the person, the medicine and the dose slot. Only after the agent read the message back and heard a clear yes. It appears in the conversation as from the person, by phone call.

Headers to send

| Header | Value |
|---|---|
| `x-kaabil-call` | `$CALL_REF` |

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `text` | string | yes | 1 to 300 characters |

Example

```json
{
  "text": "Please bring my spectacles on Sunday"
}
```

Success: **201**

| Field | Type | Required | Notes |
|---|---|---|---|
| `status` | one of "recorded", "already_recorded", "snoozed", "not_snoozed", "logged", "family_notified", "not_sent", "message_sent" | yes |  |
| `nextInMinutes` | number | no |  |
| `reason` | string | no |  |

Errors

| Status | When |
|---|---|
| 401 | The agent token is missing or wrong, or the voice agent is not set up on this server |
| 403 | The `x-kaabil-call` reference is missing, altered or more than 30 minutes old (`bad_call`) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |

With curl

```bash
curl -s -X POST -H "Authorization: Bearer $AGENT_TOOL_TOKEN" -H "x-kaabil-call: $CALL_REF" -H "Content-Type: application/json" -d '{"text":"Please bring my spectacles on Sunday"}' "$BASE/api/agent/messages"
```

## Developer console (only when KAABIL_DEV_CONSOLE=1)

### `POST /api/dev/remind-now`

**Send a 'remind now' event to the group's phones**

Who may call it: a signed-in family member, and only when the developer console is on.

Only present when the developer console is on (`KAABIL_DEV_CONSOLE=1`). For demos and tests: makes the paired phone start a reminder at once.

Request body

| Field | Type | Required | Notes |
|---|---|---|---|
| `groupId` | string | yes |  |
| `medicineId` | string | no |  |

Example

```json
{
  "groupId": "GROUP_ID"
}
```

Success: **200**

| Field | Type | Required | Notes |
|---|---|---|---|
| `ok` | true | yes |  |

Errors

| Status | When |
|---|---|
| 401 | There is no signed-in session |
| 404 | The group is not found, or it belongs to another family (the answer is the same, so ids reveal nothing) |
| 400 | The body is not valid JSON or does not match the schema (unknown fields are refused) |
| 403 | The request did not come from the app: the Origin header is not an allowed one |

With curl

```bash
curl -s -X POST -b cookies.txt -H "Origin: $BASE" -H "Content-Type: application/json" -d '{"groupId":"GROUP_ID"}' "$BASE/api/dev/remind-now"
```

With the typed client (`@kaabil/contract`)

```ts
client.dev.remindNow(groupId)
```

### `GET /dev`

**The plain test console (HTML)**

Who may call it: anyone.

Only present when the developer console is on. A developer tool, not the product screens.

Success: **200**

A single HTML page (`text/html`).

With curl

```bash
curl -s "$BASE/dev"
```

