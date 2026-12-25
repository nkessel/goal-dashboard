/**
 * Fetch parts that only a tap opens (popups, menus, celebrations) once the page has settled, so
 * they're out of the first download yet ready before the first tap (faster-and-lighter part C).
 * Call at module scope next to a `dynamic(() => import(...))`, with the same import.
 * All of them are fetched together (in parallel), so a rarer one isn't left waiting behind the rest.
 */
const queue: (() => Promise<unknown>)[] = [];
let scheduled = false;
let warmed = false;

function warmAll() {
  warmed = true;
  for (const load of queue.splice(0)) load().catch(() => {});
}

export function warmWhenIdle(load: () => Promise<unknown>) {
  if (typeof window === "undefined") return;
  queue.push(load);
  if (warmed) return void setTimeout(warmAll, 0);
  if (scheduled) return;
  scheduled = true;
  // After the load event and a beat more, so the first look and its startup work go first.
  const idle = () => ("requestIdleCallback" in window ? window.requestIdleCallback(warmAll, { timeout: 2000 }) : setTimeout(warmAll, 200));
  const go = () => setTimeout(idle, 1200);
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
