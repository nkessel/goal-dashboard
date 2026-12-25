import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { revalidatePath as nextRevalidatePath } from "next/cache";

/**
 * Taps that save behind the screen (Arch 1A, architecture plan step K). In Next, any `revalidatePath` inside a
 * server action makes the action redraw the whole screen it came from on the server and send it back: for a habit
 * tick on Today, about 25 loaders and the whole page, before the save even answers. A save run in `quietly()`
 * skips those redraws: the screen already shows the change, and `lib/settle-later.ts` refreshes it once the
 * person pauses (or before they leave the screen), so every screen still ends up fresh.
 */
const quiet = new AsyncLocalStorage<true>();

export function quietly<T>(fn: () => Promise<T>): Promise<T> {
  return quiet.run(true, fn);
}

/** `next/cache`'s revalidatePath, skipped inside `quietly()`. */
export function revalidatePath(path: string, type?: "page" | "layout") {
  if (quiet.getStore()) return;
  nextRevalidatePath(path, type);
}
