import { AUTO_EARLY_DEFAULT, cleanAutoEarly, type AutoEarly } from "@/lib/next-action";

/** WH-4S: the browser's copy of Automatic's numbers (the server keeps the real ones in `early_bonus_auto`), so a quest's pill shows what it will pay. */
const COOKIE = "early-auto";

export function readAutoEarly(cookie: string): AutoEarly {
  const m = cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  if (!m) return AUTO_EARLY_DEFAULT;
  try {
    return cleanAutoEarly(JSON.parse(decodeURIComponent(m.slice(COOKIE.length + 1))));
  } catch {
    return AUTO_EARLY_DEFAULT;
  }
}

export function writeAutoEarlyCookie(v: AutoEarly) {
  document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(v))}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new Event("early-auto-change"));
}

export function subscribeAutoEarly(cb: () => void) {
  window.addEventListener("early-auto-change", cb);
  return () => window.removeEventListener("early-auto-change", cb);
}
// Read once and kept until it changes here (every quest card asks on every draw, and reading
// `document.cookie` each time cost about 70 ms of a slowed phone's first seconds on Today).
let rawCache: string | null = null;
if (typeof window !== "undefined") {
  const drop = () => void (rawCache = null);
  window.addEventListener("early-auto-change", drop);
  document.addEventListener("visibilitychange", drop);
}
export const autoEarlyRaw = () => (rawCache ??= document.cookie.split("; ").find((c) => c.startsWith("early-auto=")) ?? "");
