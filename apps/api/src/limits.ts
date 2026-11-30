/**
 * How much one family can store. Real use is far below every number here (a person takes a handful of
 * medicines and has one or two phones). The caps stop a runaway script, or someone with an account,
 * from filling the database, and each is answered with a plain 409 the app can show.
 */
export const MAX_GROUPS_PER_USER = 10;
export const MAX_MEDICINES_PER_GROUP = 60;
export const MAX_PHONES_PER_GROUP = 10;
export const MAX_REMINDERS_PER_GROUP = 30;
/** Live streams open at once for one group and audience (the family side, or the phones). A page that reloads leaves its old stream open for a few seconds, so this is generous. */
export const MAX_STREAMS_PER_GROUP = 20;
/** A dose or alert time may be at most this far ahead of the server's clock. A phone's clock can be a little off; a time years ahead is a mistake, and would hide a real missed dose from the sweep. */
export const MAX_CLOCK_AHEAD_MS = 24 * 60 * 60_000;
