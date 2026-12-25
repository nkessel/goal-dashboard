"use client";

import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";

type Mark = { at: string; kind: "load" | "screen" | "tap" | "vital"; name: string | null; path: string; ms: number | null; done: number | null; server?: number | null; device: string };

const PRESSABLE = 'button, a[href], [role="button"], [role="menuitem"], [role="menuitemradio"], [role="radio"], [role="tab"], [role="switch"], [role="checkbox"], summary, label';
/** The screen has to stay still this long after its last change to count as settled. */
const QUIET_MS = 450;
/** A tap or screen still changing after this long is recorded as it stands. */
const CAP_MS = 10_000;

let buf: Mark[] = [];
// Worked out once and again only on resize: reading innerWidth while the page is changing makes the browser lay
// it out there and then (it showed as 176 ms of a slowed phone's first seconds on Today).
let deviceCache: string | null = null;
const device = () => {
  if (deviceCache) return deviceCache;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  deviceCache = `${ios ? "ios " : ""}${window.matchMedia("(pointer: coarse)").matches ? "phone" : "computer"} ${window.innerWidth}×${window.innerHeight}`;
  window.addEventListener("resize", () => void (deviceCache = null), { once: true });
  return deviceCache;
};
const push = (m: Omit<Mark, "device" | "path"> & { path?: string }) => {
  buf.push({ path: location.pathname, device: device(), ...m });
};
const send = (beacon: boolean) => {
  if (!buf.length) return;
  const body = JSON.stringify({ marks: buf });
  buf = [];
  try {
    if (beacon && navigator.sendBeacon) navigator.sendBeacon("/api/speed", new Blob([body], { type: "application/json" }));
    else void fetch("/api/speed", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  } catch {
    /* best effort */
  }
};
const round = (n: number | null) => (n == null ? null : Math.round(n));
/** Wall-clock time of a moment on the page's own clock (performance.now / event.timeStamp). */
const iso = (t: number) => new Date(performance.timeOrigin + t).toISOString();

/** A change the person can't have caused or be waiting for: the feedback box, ticking timers, the recorder's own nodes. */
function ignored(m: MutationRecord): boolean {
  const el = m.target instanceof Element ? m.target : m.target.parentElement;
  if (!el) return true;
  return !!el.closest("[data-feedback-root], [data-speed-ignore]");
}

/**
 * Records how fast the app answers, on the device it's used on (architecture plan step H, Arch 3A).
 * - **load:** a fresh open of the app: the server's first byte, first paint, when taps start working
 *   (`ready`) and when every section has arrived and the screen is still (`done`).
 * - **screen:** a tap on a link to another screen, until the new screen first shows (`ms`) and until
 *   it is whole and still (`done`).
 * - **tap:** any other tap, until the screen first changes (`ms`) and until it stops changing, which
 *   with the tap's save answered (`done`); `server` is when the save's answer arrived.
 * - **vital:** the browser's own numbers where it has them (LCP, INP, CLS; Safari gives fewer).
 * Times are counted from the moment the finger lifted (the event's own time), so a busy page counts.
 * Only paths and milliseconds are sent; the tap's name is in `ui_clicks` (`ClickTrail`) at the same
 * time. Nothing typed or written is ever recorded. Read them with the query in `docs/ui-check.md`.
 */
export function SpeedTrail() {
  useReportWebVitals((metric) => {
    if (!["LCP", "INP", "CLS", "FCP", "TTFB"].includes(metric.name)) return;
    // CLS is a unitless score: kept in thousandths so it fits the column.
    const value = metric.name === "CLS" ? metric.value * 1000 : metric.value;
    push({ at: new Date().toISOString(), kind: "vital", name: metric.name, ms: round(value), done: null });
  });

  useEffect(() => {
    type Pending = { kind: "load" | "screen" | "tap"; start: number; at: string; path: string; fromPath: string; first: number | null; last: number | null; server: number | null; from?: Element | null };
    let pending: Pending | null = null;
    // Saves (server actions) in flight: a tap isn't settled until its save has answered.
    let saving = 0;
    let quietTimer = 0;
    let capTimer = 0;

    const hasStandIn = () => !!document.querySelector("[data-standin]");
    const finish = () => {
      window.clearTimeout(quietTimer);
      window.clearTimeout(capTimer);
      const p = pending;
      pending = null;
      if (!p) return;
      if (p.kind === "load") {
        push({ at: p.at, kind: "load", name: "done", path: p.path, ms: round((p.last ?? performance.now()) - p.start), done: null });
        return;
      }
      // A tap that changed nothing on screen and saved nothing isn't a wait anyone felt.
      if (p.first == null && p.server == null) return;
      p.first ??= p.server!;
      // The save's whole answer (a redrawn screen streams in after the first bytes): when its last byte arrived.
      if (p.server != null) {
        for (const e of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
          if (e.initiatorType !== "fetch" || e.startTime < p.start || e.name.includes("_rsc=") || e.name.includes("/api/")) continue;
          if (e.responseEnd > p.server) p.server = e.responseEnd;
        }
      }
      const end = Math.max(p.last ?? p.first, p.server ?? 0);
      push({ at: p.at, kind: p.kind, name: null, path: p.kind === "screen" ? location.pathname : p.path, ms: round(p.first - p.start), done: round(end - p.start), server: p.server == null ? null : round(p.server - p.start) });
      if (buf.length >= 40) send(false);
    };
    const armQuiet = () => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(() => {
        // A screen isn't settled while a section's stand-in still shows.
        if (pending && pending.kind !== "tap" && hasStandIn()) return armQuiet();
        if (pending && saving > 0) return armQuiet();
        finish();
      }, QUIET_MS);
    };
    const begin = (p: Pending) => {
      if (pending) finish();
      pending = p;
      armQuiet();
      capTimer = window.setTimeout(finish, CAP_MS);
    };

    const obs = new MutationObserver((records) => {
      if (!pending) return;
      const from = pending.from;
      // A new screen counts from when it starts to show, not from the tapped link's own press look (or the bar it's in).
      if (records.every((m) => ignored(m) || (!!from && m.target instanceof Node && from.contains(m.target)))) return;
      const t = performance.now();
      pending.first ??= t;
      pending.last = t;
      armQuiet();
    });
    obs.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });

    // Server actions are fetches with a Next-Action header: count them, and note when the tap's answer arrives.
    const realFetch = window.fetch;
    const isSave = (init?: RequestInit) => {
      const h = init?.headers;
      if (!h) return false;
      if (h instanceof Headers) return h.has("next-action");
      if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === "next-action");
      return Object.keys(h).some((k) => k.toLowerCase() === "next-action");
    };
    const watched: typeof fetch = (input, init) => {
      if (!isSave(init)) return realFetch(input, init);
      const mine = pending;
      saving++;
      const done = () => {
        saving = Math.max(0, saving - 1);
        if (mine && mine === pending) {
          mine.server = performance.now();
          armQuiet();
        }
      };
      return realFetch(input, init).then(
        (r) => (done(), r),
        (e) => {
          done();
          throw e;
        }
      );
    };
    window.fetch = watched;

    // The fresh open: server's first byte, first paint, taps working now, then whole and still.
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    const now = performance.now();
    const at = iso(0);
    if (nav) push({ at, kind: "load", name: "ttfb", ms: round(nav.responseStart), done: null });
    if (fcp) push({ at, kind: "load", name: "fcp", ms: round(fcp.startTime), done: null });
    push({ at, kind: "load", name: "ready", ms: round(now), done: null });
    begin({ kind: "load", start: 0, at, path: location.pathname, fromPath: location.pathname, first: now, last: now, server: null });

    const onClick = (e: MouseEvent) => {
      const t = e.target instanceof Element ? e.target.closest(PRESSABLE) : null;
      if (!t || t.closest("[data-feedback-root]")) return;
      let kind: "screen" | "tap" = "tap";
      if (t instanceof HTMLAnchorElement && t.href && !t.target && !e.metaKey && !e.ctrlKey) {
        try {
          const u = new URL(t.href);
          if (u.origin === location.origin && u.pathname !== location.pathname) kind = "screen";
        } catch {
          /* not a link we can read */
        }
      }
      // A load still settling is cut short by the first tap: from here the tap is what's waited on.
      begin({ kind, start: e.timeStamp, at: iso(e.timeStamp), path: location.pathname, fromPath: location.pathname, first: null, last: null, server: null, from: kind === "screen" ? (t.closest("nav") ?? t) : null });
    };
    // Back and forward count as opening a screen too.
    const onPop = () => begin({ kind: "screen", start: performance.now(), at: new Date().toISOString(), path: location.pathname, fromPath: "", first: null, last: null, server: null });

    const timer = window.setInterval(() => send(false), 20_000);
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        finish();
        send(true);
      }
    };
    const onLeave = () => send(true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      obs.disconnect();
      if (window.fetch === watched) window.fetch = realFetch;
      window.clearInterval(timer);
      window.clearTimeout(quietTimer);
      window.clearTimeout(capTimer);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      send(true);
    };
  }, []);
  return null;
}
