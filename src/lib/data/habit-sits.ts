import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { writeExtra } from "@/lib/data/extras";
import * as ritesData from "@/lib/data/rites";
import * as xp from "@/lib/data/xp";
import * as rewardsData from "@/lib/data/rewards";
import { supabaseAdmin } from "@/lib/supabase/server";
import { coinsForXp } from "@/lib/coins";
import { cleanHabitSits, sitCoins, sitXp, type HabitSits, type Sit } from "@/lib/habit-sits";

async function load(ownerId: string): Promise<HabitSits> {
  const { data } = await supabaseAdmin().from("profiles").select("life_wheel").eq("id", ownerId).maybeSingle<{ life_wheel: Record<string, unknown> | null }>();
  return cleanHabitSits(data?.life_wheel?.habitSits);
}

async function store(ownerId: string, sits: HabitSits) {
  // The last 30 days are enough for an undo.
  const days = Object.fromEntries(Object.entries(sits.days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 30));
  const { error } = await writeExtra(ownerId, "habitSits", { best: sits.best, days });
  if (error) throw new Error(`Couldn't save: ${error.message}`);
}

export type SavedSit = { id: string; seconds: number; xp: number; coinsEarned: number; n: number; best: number; newBest: boolean; prevBest: number; dayXp: number; daySeconds: number };

/** Save a sit: it pays XP by the second; the day's first one completes the habit. */
export async function saveSitForOwner(ownerId: string, riteId: string, day: string, seconds: number): Promise<SavedSit> {
  const rite = await ritesData.getRite(riteId, ownerId);
  if (!rite) throw new Error("That habit is gone.");
  if (rite.timer_xp_per_minute == null) throw new Error("That habit has no timer.");
  const secs = Math.max(1, Math.min(86_400, Math.round(Number(seconds) || 0)));
  const earned = sitXp(secs, rite.timer_xp_per_minute);
  const sits = await load(ownerId);
  const list = [...(sits.days[day]?.[riteId] ?? [])];
  const prevBest = sits.best[riteId] ?? 0;
  const newBest = prevBest > 0 && secs > prevBest;
  // Coins follow this habit's own rate (1 per 50 XP unless set); kept as what it pays beyond the automatic coins, as habits do.
  const adj = sitCoins(earned, rite.timer_coins, rite.timer_coins_per_xp) - coinsForXp(earned);
  const sit: Sit = { id: randomUUID(), s: secs, xp: earned, at: new Date().toISOString(), ...(adj !== 0 ? { a: adj } : {}), ...(secs > prevBest ? { prev: prevBest } : {}) };
  let coinsEarned = 0;
  // The first sit of the day is the habit's completion.
  if (list.length === 0) await ritesData.addRiteCompletion(ownerId, riteId, day, earned, adj);
  if (earned > 0) coinsEarned = (await xp.awardXp(ownerId, earned, "task_completed")).coinsEarned;
  if (adj !== 0) {
    await rewardsData.addCoins(ownerId, adj);
    coinsEarned += adj;
  }
  list.push(sit);
  sits.days[day] = { ...(sits.days[day] ?? {}), [riteId]: list };
  if (secs > prevBest) sits.best[riteId] = secs;
  await store(ownerId, sits);
  revalidatePath("/");
  return { id: sit.id, seconds: secs, xp: earned, coinsEarned, n: list.length, best: sits.best[riteId] ?? secs, newBest, prevBest, dayXp: list.reduce((a, x) => a + x.xp, 0), daySeconds: list.reduce((a, x) => a + x.s, 0) };
}

/** Take back one sit: its XP and coins come out; the habit goes back to open when it was the day's only one. */
export async function undoSitForOwner(ownerId: string, riteId: string, day: string, sitId: string) {
  const sits = await load(ownerId);
  const list = [...(sits.days[day]?.[riteId] ?? [])];
  const at = list.findIndex((x) => x.id === sitId);
  if (at < 0) return { n: list.length, best: sits.best[riteId] ?? 0, dayXp: list.reduce((a, x) => a + x.xp, 0), daySeconds: list.reduce((a, x) => a + x.s, 0) };
  const [gone] = list.splice(at, 1);
  const db = supabaseAdmin();
  if (list.length === 0) {
    const paid = await ritesData.removeRiteCompletion(ownerId, riteId, day);
    if (paid && paid.xp > 0) await xp.awardXp(ownerId, -paid.xp, "task_completed").catch(() => {});
    if (paid && paid.coins !== 0) await rewardsData.addCoins(ownerId, -paid.coins).catch(() => {});
    delete sits.days[day]?.[riteId];
  } else {
    if (gone.xp > 0) await xp.awardXp(ownerId, -gone.xp, "task_completed").catch(() => {});
    if (gone.a) await rewardsData.addCoins(ownerId, -gone.a).catch(() => {});
    // The completion keeps the first sit's XP and coins.
    if (at === 0) await db.from("rite_completions").update({ xp_awarded: list[0].xp, coins_awarded: list[0].a ?? 0 }).eq("owner_id", ownerId).eq("rite_id", riteId).eq("day", day);
    sits.days[day] = { ...(sits.days[day] ?? {}), [riteId]: list };
  }
  // A sit that set the best takes it back with it.
  if (gone.prev !== undefined && sits.best[riteId] === gone.s) {
    if (gone.prev > 0) sits.best[riteId] = gone.prev;
    else delete sits.best[riteId];
  }
  await store(ownerId, sits);
  revalidatePath("/");
  return { n: list.length, best: sits.best[riteId] ?? 0, dayXp: list.reduce((a, x) => a + x.xp, 0), daySeconds: list.reduce((a, x) => a + x.s, 0) };
}

/** Change what one sit paid (the XP on its completion card). */
export async function setSitXpForOwner(ownerId: string, riteId: string, day: string, sitId: string, xpValue: number) {
  const next = Math.max(0, Math.min(5000, Math.round(Number(xpValue) || 0)));
  const sits = await load(ownerId);
  const list = [...(sits.days[day]?.[riteId] ?? [])];
  const at = list.findIndex((x) => x.id === sitId);
  if (at < 0) throw new Error("That sit is gone.");
  const delta = next - list[at].xp;
  list[at] = { ...list[at], xp: next };
  sits.days[day] = { ...(sits.days[day] ?? {}), [riteId]: list };
  if (at === 0) await supabaseAdmin().from("rite_completions").update({ xp_awarded: next }).eq("owner_id", ownerId).eq("rite_id", riteId).eq("day", day);
  if (delta !== 0) await xp.awardXp(ownerId, delta, "task_completed", undefined, null, { basis: list[at].xp - delta }).catch(() => {});
  await store(ownerId, sits);
  revalidatePath("/");
  return { xp: next, dayXp: list.reduce((a, x) => a + x.xp, 0) };
}

/** Change the coins one sit paid (the coins on its completion card): `coins` is what it should have paid in all. */
export async function setSitCoinsForOwner(ownerId: string, riteId: string, day: string, sitId: string, coins: number) {
  const want = Math.max(0, Math.min(1000, Math.round(Number(coins) || 0)));
  const sits = await load(ownerId);
  const list = [...(sits.days[day]?.[riteId] ?? [])];
  const at = list.findIndex((x) => x.id === sitId);
  if (at < 0) throw new Error("That sit is gone.");
  const next = want - coinsForXp(list[at].xp);
  const delta = next - (list[at].a ?? 0);
  list[at] = { ...list[at], a: next !== 0 ? next : undefined };
  sits.days[day] = { ...(sits.days[day] ?? {}), [riteId]: list };
  if (at === 0) await supabaseAdmin().from("rite_completions").update({ coins_awarded: next }).eq("owner_id", ownerId).eq("rite_id", riteId).eq("day", day);
  if (delta !== 0) await rewardsData.addCoins(ownerId, delta);
  await store(ownerId, sits);
  revalidatePath("/");
  return { coins: want };
}

/** Un-ticking the habit: the day's sits after the first go too (the first was the completion itself, taken back by the caller). */
export async function clearSitsForOwner(ownerId: string, riteId: string, day: string) {
  const sits = await load(ownerId);
  const list = sits.days[day]?.[riteId] ?? [];
  if (!list.length) return;
  for (const x of list.slice(1)) {
    if (x.xp > 0) await xp.awardXp(ownerId, -x.xp, "task_completed").catch(() => {});
    if (x.a) await rewardsData.addCoins(ownerId, -x.a).catch(() => {});
  }
  for (const x of list) {
    if (x.prev === undefined || sits.best[riteId] !== x.s) continue;
    if (x.prev > 0) sits.best[riteId] = x.prev;
    else delete sits.best[riteId];
  }
  delete sits.days[day]?.[riteId];
  await store(ownerId, sits);
}
