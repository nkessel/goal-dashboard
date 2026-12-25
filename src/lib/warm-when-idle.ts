/**
 * Fetch parts that only a tap opens (popups, menus, celebrations) once the page has settled, so
 * they're out of the first download yet ready before the first tap (faster-and-lighter part C).
 * Call at module scope next to a `dynamic(() => import(...))`, with the same import.
 */
const queue: (() => Promise<unknown>)[] = [];
let started = false;

function drain() {
  const next = queue.shift();
  if (!next) return;
  const idle = (cb: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 200));
  idle(() => {
    next().catch(() => {}).finally(drain);
  });
}

export function warmWhenIdle(load: () => Promise<unknown>) {
  if (typeof window === "undefined") return;
  queue.push(load);
  if (started) return;
  started = true;
  // After the load event and a beat more, so the first look and its startup work go first.
  const go = () => setTimeout(drain, 1500);
  if (document.readyState === "complete") go();
  else window.addEventListener("load", go, { once: true });
}
