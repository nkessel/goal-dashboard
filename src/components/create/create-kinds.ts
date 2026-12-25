/** What the + sheet can make, and its journal draft key: kept apart from `CreateSheet` so the + button doesn't load the sheet. */
export type CreateKind = "tiny" | "quest" | "now" | "habit" | "reward" | "rite" | "journal" | "board" | "subboard";

/** An unfinished journal entry handed from the + sheet to the journal screen. */
export const JOURNAL_DRAFT_KEY = "journal-draft";
