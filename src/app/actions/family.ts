"use server";

import { revalidatePath } from "next/cache";
import { requireProfileId, readExtras } from "./_shared";
import { writeExtra } from "@/lib/data/extras";
import { createTask } from "@/lib/data/tasks";
import { supabaseAdmin } from "@/lib/supabase/server";
import { cleanKitchen, cleanMeals, cleanPhotos, KITCHEN_KEY, MEALS_KEY, PHOTOS_KEY, type KitchenItem } from "@/lib/family-data";

/** Your dinner for one day on the family meal plan (empty text clears it). */
export async function saveFamilyMealAction(day: string, text: string) {
  const ownerId = await requireProfileId();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("That day isn't right.");
  const meals = cleanMeals((await readExtras(ownerId))[MEALS_KEY]);
  const t = text.trim().slice(0, 80);
  if (t) meals[day] = t;
  else delete meals[day];
  // Keep a few weeks back, so the list doesn't grow forever.
  const cutoff = new Date(Date.now() - 21 * 86400_000).toISOString().slice(0, 10);
  for (const k of Object.keys(meals)) if (k < cutoff) delete meals[k];
  const { error } = await writeExtra(ownerId, MEALS_KEY, meals);
  if (error) throw new Error("Couldn't save that.");
  revalidatePath("/family");
}

/** Your kitchen inventory, saved whole (you edit only your own items). */
export async function saveKitchenAction(items: KitchenItem[]) {
  const ownerId = await requireProfileId();
  const { error } = await writeExtra(ownerId, KITCHEN_KEY, cleanKitchen(items));
  if (error) throw new Error("Couldn't save that.");
  revalidatePath("/family");
}

/** Take one of your photos off the slideshow (and delete its file). */
export async function removeFamilyPhotoAction(id: string) {
  const ownerId = await requireProfileId();
  const photos = cleanPhotos((await readExtras(ownerId))[PHOTOS_KEY]);
  if (!photos.some((p) => p.id === id)) return;
  const { error } = await writeExtra(ownerId, PHOTOS_KEY, photos.filter((p) => p.id !== id));
  if (error) throw new Error("Couldn't remove that.");
  await supabaseAdmin().from("attachments").delete().eq("owner_id", ownerId).eq("id", id);
  revalidatePath("/family");
}

/**
 * A to-do added on the family board: due on the day it was added, so it shows on the board at once
 * (a plain quest with no date never reached the board's next-week filter).
 */
export async function addFamilyTodoAction(title: string, dueAt: string) {
  const ownerId = await requireProfileId();
  const t = title.trim().slice(0, 200);
  if (!t) throw new Error("A to-do needs a name.");
  const due = new Date(dueAt);
  if (Number.isNaN(due.getTime())) throw new Error("That day isn't right.");
  const task = await createTask(ownerId, { title: t, dueAt: due.toISOString() });
  revalidatePath("/");
  revalidatePath("/family");
  return task.id;
}
