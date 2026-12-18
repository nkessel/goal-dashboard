/** What each person keeps for the family board, in their own `profiles.life_wheel` (one key each). */
export type FamilyMeals = Record<string, string>; // "YYYY-MM-DD" -> dinner
export type KitchenStatus = "plenty" | "low" | "out";
export type KitchenItem = { id: string; name: string; status: KitchenStatus };
export type FamilyPhoto = { id: string; name: string; src?: string }; // src only on the sample board
export const MEALS_KEY = "family_meals";
export const KITCHEN_KEY = "family_kitchen";
export const PHOTOS_KEY = "family_photos";

export function cleanMeals(v: unknown): FamilyMeals {
  const out: FamilyMeals = {};
  if (v && typeof v === "object")
    for (const [k, t] of Object.entries(v as Record<string, unknown>)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof t === "string" && t.trim()) out[k] = t.trim().slice(0, 80);
  return out;
}
export function cleanKitchen(v: unknown): KitchenItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is KitchenItem => !!x && typeof x.id === "string" && typeof x.name === "string" && ["plenty", "low", "out"].includes(x.status))
    .slice(0, 150)
    .map((x) => ({ id: x.id.slice(0, 40), name: x.name.trim().slice(0, 60), status: x.status }));
}
export function cleanPhotos(v: unknown): FamilyPhoto[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is FamilyPhoto => !!x && typeof x.id === "string" && /^[0-9a-f-]{36}$/i.test(x.id)).slice(0, 80).map((x) => ({ id: x.id, name: String(x.name ?? "").slice(0, 120) }));
}
