import type { Task } from "@/lib/data/types";

/** `habit` marks a daily habit shown as a quest (focus mode for a habit). */
export type TaskWithCategory = Task & { categoryLabel?: string | null; habit?: { riteId: string; day: string } };

/**
 * A daily habit dressed as a quest, so it can use focus mode (timer and
 * all). Its id is "habit:<id>"; finishing it ticks the habit for `day`.
 */
export function habitAsTask(h: { id: string; title: string; description: string | null; xp_value: number; estimate_minutes?: number | null; icon_key?: string | null; icon_source?: string | null }, day: string): TaskWithCategory {
  return {
    id: `habit:${h.id}`,
    title: h.title,
    description: h.description,
    xp_value: h.xp_value,
    estimate_minutes: h.estimate_minutes ?? null,
    icon_key: h.icon_key ?? null,
    icon_source: (h.icon_source as Task["icon_source"]) ?? "monster",
    importance: 0,
    urgency: 0,
    progress: 0,
    status: "open",
    categoryLabel: "Daily habit",
    habit: { riteId: h.id, day },
  } as unknown as TaskWithCategory;
}
