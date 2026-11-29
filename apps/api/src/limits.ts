/**
 * How much one family can store. Real use is far below every number here (a person takes a handful of
 * medicines and has one or two phones). The caps stop a runaway script, or someone with an account,
 * from filling the database, and each is answered with a plain 409 the app can show.
 */
export const MAX_GROUPS_PER_USER = 10;
export const MAX_MEDICINES_PER_GROUP = 60;
export const MAX_PHONES_PER_GROUP = 10;
/** Live streams open at once for one group and audience (the family side, or the phones). A page that reloads leaves its old stream open for a few seconds, so this is generous. */
export const MAX_STREAMS_PER_GROUP = 20;
