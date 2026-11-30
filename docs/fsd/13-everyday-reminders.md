# 13. Everyday reminders and the person's home (EVD)

Release P: built, from the Doop screens M28 to M30. Legend: [README](README.md).

Kaabil is not only a medicine app. A family can set up the small things around a day (a walk, water, a meal, an appointment, a bill), and the person answers Done or Not today. This chapter also covers the person's home tiles and "How I feel today".

## Rules

| # | Rule |
|---|---|
| E1 | An everyday reminder is not a dose. It has no confirm step, and an answer raises no alert. |
| E2 | "Not today" is the person's choice, never a problem. Kaabil never calls it missed, and the family gets no alert for it. |
| E3 | An unanswered reminder shows as "Not done" on the family's page an hour after its time. Nothing is sent. |
| E4 | The text on the person's screen is the title and note the family typed. Kaabil writes no new sentence for it, so no language is invented (AGENTS rule 3). |
| E5 | A tile that is not built is not drawn. A tap on a tile never sends anything by itself. |
| E6 | Kaabil never says a call was made: the call tile opens the dialler (`tel:`) and the person presses call. |
| E7 | Kaabil gives no advice about how the person feels. "How I feel today" only passes on what the person chose to say. |

## Requirements

### FR-EVD-01 The family adds and removes everyday reminders — P, built

A title (up to 60 characters), a kind (walk, water, meal, appointment, bill, other), one to six times, an optional date for a one-off, an optional note (up to 120 characters). On a phone it is the family's **Everyday** page (`/family/everyday`).

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-01-1 | The Everyday page | the family adds "Evening walk" at 17:00 | it is listed with "17:00 · every day" and what today looks like ("Next 17:00"), and it is still there after a reload |
| AC-EVD-01-2 | The add form | the title is empty or only spaces | nothing is saved and the form says "Write what the reminder is for." |
| AC-EVD-01-3 | The add form | a time is repeated, or more than six are given, or a time is not `HH:MM` | a repeated time is kept once; the rest are refused in plain words (the server answers 400 `invalid_body`) |
| AC-EVD-01-4 | A reminder with a date | the day is not that date | it has no slot that day and the family sees "Not today" |
| AC-EVD-01-5 | A group with 30 reminders | the family adds another | it is refused (409 `too_many_reminders`) and nothing changes |
| AC-EVD-01-6 | A viewer in the group | they try to add or remove one | they can read the list; the server answers 403 `read_only` and nothing changes |
| AC-EVD-01-7 | A reminder with answers | the family removes it | the reminder and its answers are gone, and the phone is told |

### FR-EVD-02 The person answers: Done, or Not today — P, built

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-02-1 | A reminder whose time has come, unanswered, within the hour | the person opens home | a reminder card is at the top with the title, the note, **Done** and **Not today** (both buttons at least 72 px high), and no word of alarm |
| AC-EVD-02-2 | The card is shown | the person presses Done | the card goes at once, the family sees "Done today", and no alert exists |
| AC-EVD-02-3 | The card is shown | the person presses Not today | the card goes, the family sees "Skipped today", and no alert exists |
| AC-EVD-02-4 | A reminder an hour past its time, unanswered | the family looks | it shows "Not done" and nothing is sent to anyone |
| AC-EVD-02-5 | An answer already saved for a reminder, day and time | the person answers again | the first answer is kept and returned; the family never sees it change |
| AC-EVD-02-6 | A reminder | an answer arrives for a time it does not have, for another day than a one-off's, or for a day more than two days from the server's | it is refused (400 `invalid_mark`) and nothing is saved |

### FR-EVD-03 My day — P, built

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-03-1 | Doses and reminders today | the person opens My day | both are listed in time order, each with where it stands: Now, Later, Done, Not today or Not done |
| AC-EVD-03-2 | A reminder is due | My day is open | it carries Done and Not today, as on the card |

### FR-EVD-04 How I feel today — P, built

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-04-1 | The page | the person picks "I am not feeling well" | nothing is sent and nothing appears in the messages |
| AC-EVD-04-2 | A pick | the person presses Send to my family | the sentence goes to the family as a message in the person's own words ("I am not feeling well today."), and the page says it was sent |
| AC-EVD-04-3 | Any pick | it is sent | Kaabil adds no advice, no meaning and no promise about what the family will do |

### FR-EVD-05 Home tiles and calling the family — P, built

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-05-1 | A phone | the person opens home | the tiles are Call (the first contact), Tell the family, How I feel today, My day and My medicines, each with a way back |
| AC-EVD-05-2 | A contact is saved | the person taps Call | the dialler opens with the number; Kaabil does not say a call was made |
| AC-EVD-05-3 | No contact is saved | home is shown | the call tile says "No contact added yet" and does nothing |
| AC-EVD-05-4 | Any state | home is shown | no tile for something that is not built is drawn |

### FR-EVD-06 Shared with the phone, or on this browser — P, built

| AC | Given | When | Then |
|---|---|---|---|
| AC-EVD-06-1 | A signed-in family member and a paired phone | the family adds a reminder | the phone gets a live `reminder` event and shows it, and the family sees the phone's answer the same way |
| AC-EVD-06-2 | No account | the demo is used | the reminders live on this browser only and the page says so; the demo clock decides what is due |
| AC-EVD-06-3 | A list fetched late | an answer was saved while it was on its way | the late list is dropped, so a card the person closed does not come back |
| AC-EVD-06-4 | A paired phone | the time passes | it works from its own real clock, so a reminder becomes due while the page is open |

## Not built (named, not drawn)

- Reading the reminder aloud in the family's own recorded voice (Doop M29 shows it). Recordings exist only for Kaabil's fixed sentences, and these lines are the family's own words.
- "Is this message safe?" and "Songs from family" tiles (M28). The link guard is a placeholder (chapter 7).
- A reminder the day before an appointment. The family sets the time it wants.
- A scheduled daily check-in question. "How I feel today" is something the person opens.
