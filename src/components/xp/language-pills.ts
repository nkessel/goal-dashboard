/** The welcome screen's habit pills: each opens its own window (Learn a language stays over every screen). Kept apart from `LearnLanguage` so the pills don't bring the whole window with them. */
export const HABIT_PILLS = [{ key: "language", label: "Learn a language", icon: "🗣" }] as const;
export type HabitPillKey = (typeof HABIT_PILLS)[number]["key"];

export const openLanguageWindow = () => window.dispatchEvent(new Event("language-window"));
