/** Window events the quest editor sends so the quest's card can glide out of its list (detail: the quest id). */
export const QUEST_LEAVE_EVENT = "quest-leave";
/** The delete or archive failed: the card comes back. */
export const QUEST_STAY_EVENT = "quest-stay";

export function questLeaving(id: string, leaving: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(leaving ? QUEST_LEAVE_EVENT : QUEST_STAY_EVENT, { detail: id }));
}
