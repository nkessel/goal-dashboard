"use server";

import * as sitsData from "@/lib/data/habit-sits";
import { requireProfileId, assertDay, QUEST_ID } from "./_shared";

// Timed sits for habits with the meditation timer (owner, Nov 28). The data lives in lib/data/habit-sits.ts.

/** Save a sit of `seconds`: pays XP by the second; the day's first one ticks the habit. */
export async function saveSitAction(riteId: string, day: string, seconds: number) {
  const ownerId = await requireProfileId();
  assertDay(day);
  if (!QUEST_ID.test(riteId)) throw new Error("Unknown habit.");
  return sitsData.saveSitForOwner(ownerId, riteId, day, seconds);
}

/** Take back one sit (its XP and coins come out). */
export async function undoSitAction(riteId: string, day: string, sitId: string) {
  const ownerId = await requireProfileId();
  assertDay(day);
  if (!QUEST_ID.test(riteId)) throw new Error("Unknown habit.");
  return sitsData.undoSitForOwner(ownerId, riteId, day, String(sitId).slice(0, 40));
}

/** Change what a sit paid (the XP on its completion card). */
export async function setSitXpAction(riteId: string, day: string, sitId: string, xpValue: number) {
  const ownerId = await requireProfileId();
  assertDay(day);
  if (!QUEST_ID.test(riteId)) throw new Error("Unknown habit.");
  return sitsData.setSitXpForOwner(ownerId, riteId, day, String(sitId).slice(0, 40), xpValue);
}

/** Change the coins a sit paid (the coins on its completion card). */
export async function setSitCoinsAction(riteId: string, day: string, sitId: string, coins: number) {
  const ownerId = await requireProfileId();
  assertDay(day);
  if (!QUEST_ID.test(riteId)) throw new Error("Unknown habit.");
  return sitsData.setSitCoinsForOwner(ownerId, riteId, day, String(sitId).slice(0, 40), coins);
}
