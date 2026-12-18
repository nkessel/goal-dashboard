import { requireSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getProfileById } from "@/lib/data/profiles";
import { listFriendIds } from "@/lib/data/friendships";
import { getShareSettings } from "@/lib/data/sharing";
import { listOpenTasksForOwnerWithCategory, listCalendarTasksForOwner } from "@/lib/data/tasks";
import { listSharedBoards } from "@/lib/data/party";
import { shares } from "@/lib/sharing";
import { FamilyBoard, type FamilyPerson, type FamilyItem, type FamilyList } from "@/components/family/FamilyBoard";
import type { Task } from "@/lib/data/types";
import { readExtras } from "@/app/actions/_shared";
import { cleanKitchen, cleanMeals, cleanPhotos, KITCHEN_KEY, MEALS_KEY, PHOTOS_KEY } from "@/lib/family-data";

export const metadata = { title: "Family board" };

/** A person's open quests worth showing on the board: today's focus, then anything due or scheduled in the next week. */
function pickTodos(tasks: Task[], until: number): Task[] {
  const when = (t: Task) => {
    const s = t.scheduled_start ?? t.due_at ?? null;
    return s ? new Date(s).getTime() : Infinity;
  };
  return tasks
    .filter((t) => t.is_manual_priority || when(t) <= until)
    .sort((a, b) => Number(b.is_manual_priority) - Number(a.is_manual_priority) || when(a) - when(b))
    .slice(0, 12);
}

const item = (t: Task, owner: string): FamilyItem => ({
  id: t.id,
  title: t.title,
  owner,
  start: t.scheduled_start,
  end: t.scheduled_end,
  due: t.due_at ?? null,
  done: t.status === "completed",
  private: !!t.is_private,
});

/**
 * The family board (owner, Dec 17): a plain task manager with no coins, XP or character, for him,
 * Tiffany and his parents. Everyone keeps their own quests and sees each other's shared ones
 * ("Anything can be private or public", "Public by default"). Family = your party.
 */
export default async function FamilyPage() {
  const session = await requireSession();
  const meId = session.user.id;
  const now = new Date();
  const start = new Date(now.getTime() - 36 * 3600_000);
  const end = new Date(now.getTime() + 8 * 86400_000);
  const friendIds = await listFriendIds(meId);
  const ids = [meId, ...friendIds];

  const people = await Promise.all(
    ids.map(async (id): Promise<FamilyPerson | null> => {
      const mine = id === meId;
      const [profile, share] = await Promise.all([getProfileById(id), mine ? Promise.resolve({}) : getShareSettings(id)]);
      if (!profile) return null;
      const seesToday = mine || shares(share, "today");
      const seesCal = mine || shares(share, "calendar");
      const [open, cal, privateBoards, extras] = await Promise.all([
        seesToday ? listOpenTasksForOwnerWithCategory(id) : Promise.resolve([]),
        seesCal ? listCalendarTasksForOwner(id, start, end) : Promise.resolve([]),
        mine
          ? Promise.resolve(new Set<string>())
          : supabaseAdmin()
              .from("boards")
              .select("id")
              .eq("owner_id", id)
              .eq("is_private", true)
              .then(({ data }) => new Set((data ?? []).map((b) => b.id as string))),
        readExtras(id).catch(() => ({}) as Record<string, unknown>),
      ]);
      const visible = (t: Task) => mine || (!t.is_private && !(t.board_id && privateBoards.has(t.board_id)));
      return {
        id,
        me: mine,
        name: mine ? "Me" : profile.name?.split(" ")[0] ?? "Friend",
        todos: pickTodos(open.filter(visible), end.getTime()).map((t) => item(t, id)),
        events: cal.filter((t) => visible(t) && t.scheduled_start).map((t) => item(t, id)),
        meals: cleanMeals(extras[MEALS_KEY]),
        kitchen: cleanKitchen(extras[KITCHEN_KEY]),
        photos: cleanPhotos(extras[PHOTOS_KEY]),
      };
    })
  );

  const boards = await listSharedBoards(meId).catch(() => []);
  const lists: FamilyList[] = boards.map((b) => ({
    id: b.board.id,
    title: b.board.title,
    owner: b.owner.id,
    items: b.quests.slice(0, 20).map((q) => ({ id: q.id, title: q.title })),
  }));

  return <FamilyBoard people={people.filter((p): p is FamilyPerson => !!p)} lists={lists} />;
}
