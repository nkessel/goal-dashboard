"use client";

import { PerchedOwl } from "./PerchedOwl";
import { useEveningMode } from "@/components/evening/evening-clock";
import { ToucanGuide } from "@/components/layout/LazyShell";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type Modifier } from "@dnd-kit/core";
import { SortableContext, arrayMove, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useViewTransitionNavigate } from "@/components/ui/ViewTransitionProvider";
import { normalizeNavOrder, type NavHref } from "@/lib/nav-order";
import { saveNavOrderAction } from "@/app/actions";
import { sensorOptions } from "@/lib/drag-sensors";

type Theme = "calm" | "adventure";

/**
 * Simple line icons for Calm (per HANDOFF.md "Theme switching" §3 — Calm
 * keeps hand-drawn SVGs, only Adventure swaps to the painted ui-*.png set).
 */
function calmIcon(name: string, color: string) {
  switch (name) {
    case "calendar":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="5" width="18" height="16" rx="2" stroke={color} strokeWidth="1.6" />
          <path d="M3 9h18M8 3v4M16 3v4" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    case "grid":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <rect x="4" y="4" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.6" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.6" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.6" />
          <rect x="13" y="13" width="7" height="7" rx="1.5" stroke={color} strokeWidth="1.6" />
        </svg>
      );
    case "now":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="4.5" fill={color} />
        </svg>
      );
    case "insights":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "target":
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="4.8" stroke={color} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="1.6" fill={color} />
        </svg>
      );
    default:
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <circle cx="9" cy="9" r="3" stroke={color} strokeWidth="1.6" />
          <circle cx="17" cy="10" r="2.3" stroke={color} strokeWidth="1.6" />
          <path d="M4 19c.5-3 2.5-5 5-5s4.5 2 5 5" stroke={color} strokeWidth="1.6" fill="none" />
          <path d="M14.5 19c.3-2.2 1.8-3.8 3.5-3.8" stroke={color} strokeWidth="1.6" fill="none" />
        </svg>
      );
  }
}

type NavItem = {
  href: NavHref;
  key: "calendar" | "grid" | "now" | "insights" | "party";
  /** Other paths that belong to this tab. */
  also?: string[];
  /** Deliberate divergence from mockup.png, per HANDOFF.md §5: Goals/Boards
   * uses ui-grid (four squares), Priority uses ui-target (bullseye) — the
   * opposite of the original painted reference. Keep it this way. */
  adventureIcon: string;
  adventureLabel: string;
  calmLabel: string;
};
const ITEMS: NavItem[] = [
  { href: "/calendar", key: "calendar", adventureIcon: "ui-scroll.png", adventureLabel: "Calendar", calmLabel: "Calendar" },
  { href: "/boards", key: "grid", adventureIcon: "ui-grid.png", adventureLabel: "All Quests", calmLabel: "Quests", also: ["/matrix"] },
  { href: "/", key: "now", adventureIcon: "ui-compass.png", adventureLabel: "Today's Quest", calmLabel: "Now" },
  { href: "/insights", key: "insights", adventureIcon: "ui-insights.svg", adventureLabel: "Insights", calmLabel: "Insights" },
  { href: "/feed", key: "party", adventureIcon: "ui-party-simple.svg", adventureLabel: "Party", calmLabel: "Friends" },
];

/** Index of the nav item a pathname belongs to in the order shown, or -1 if
 * it's not one of the main tabs (a detail page, settings, etc). */
function navIndex(items: NavItem[], pathname: string) {
  return items.findIndex((item) => onTab(item, pathname));
}

// The order chosen on this page, ahead of the account: the shell re-mounts on
// every screen change and prefetched screens still carry the old order, so the
// latest drag wins here until the next full load.
let chosenOrder: NavHref[] | null = null;
const orderListeners = new Set<() => void>();
function subscribeOrder(fn: () => void) {
  orderListeners.add(fn);
  return () => void orderListeners.delete(fn);
}
function setChosenOrder(order: NavHref[]) {
  chosenOrder = order;
  for (const fn of orderListeners) fn();
}

/** A dragged tab moves only sideways and never leaves the screen. */
const alongTheBar: Modifier = ({ transform, draggingNodeRect }) => {
  if (!draggingNodeRect || typeof window === "undefined") return { ...transform, y: 0 };
  const min = -draggingNodeRect.left;
  const max = window.innerWidth - draggingNodeRect.right;
  return { ...transform, x: Math.min(max, Math.max(min, transform.x)), y: 0 };
};

/** One tab, held and dragged sideways to move it (no grips: the tab itself moves). */
function NavSlot({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-nav-slot
      className="relative flex min-w-0 flex-auto items-stretch"
      style={{
        zIndex: isDragging ? 3 : 1,
        transform: transform ? CSS.Transform.toString({ ...transform, y: 0, scaleX: 1, scaleY: 1 }) : undefined,
        transition,
        filter: isDragging ? "drop-shadow(0 4px 8px rgba(0,0,0,.55)) brightness(1.12)" : undefined,
        touchAction: "manipulation",
      }}
    >
      {children}
    </div>
  );
}

function onTab(item: { href: string; also?: string[] }, pathname: string) {
  if (item.href === "/") return pathname === "/";
  return [item.href, ...(item.also ?? [])].some((h) => pathname.startsWith(h));
}

type NavProps = { theme: Theme; name?: string | null; toucan?: unknown; navOrder?: unknown };
// The bar's props as last drawn, so a tab's stand-in can show the very same bar (same look, same
// order) at once, before the real screen has told it anything.
let lastNavProps: NavProps | null = null;

/** The bar for a stand-in screen: as last drawn, or nothing until a real screen has drawn one. */
export function StandInNav() {
  return lastNavProps ? <BottomNav {...lastNavProps} /> : null;
}

export function BottomNav({ theme, name = null, toucan = null, navOrder = null }: NavProps) {
  useEffect(() => {
    lastNavProps = { theme, name, toucan, navOrder };
  }, [theme, name, toucan, navOrder]);
  const pathname = usePathname();
  const chosen = useSyncExternalStore(subscribeOrder, () => chosenOrder, () => null);
  const order = chosen ?? normalizeNavOrder(navOrder);
  const items = order.map((h) => ITEMS.find((it) => it.href === h)!);
  const orderKey = order.join(",");
  const [dragging, setDragging] = useState(false);
  const justDragged = useRef(false);
  const dropped = () => {
    setDragging(false);
    justDragged.current = true;
    window.setTimeout(() => (justDragged.current = false), 350);
  };
  // A hold (finger) or a small move (mouse) picks a tab up; a plain tap still opens it.
  const sensors = useSensors(
    useSensor(MouseSensor, sensorOptions({ activationConstraint: { distance: 8 } })),
    useSensor(TouchSensor, sensorOptions({ activationConstraint: { delay: 380, tolerance: 8 } }))
  );
  function onDragEnd(e: DragEndEvent) {
    dropped();
    const from = order.indexOf(e.active.id as NavHref);
    const to = e.over ? order.indexOf(e.over.id as NavHref) : -1;
    if (from < 0 || to < 0 || from === to) return;
    const next = arrayMove(order, from, to);
    setChosenOrder(next);
    saveNavOrderAction(next).catch(() => {});
  }
  const router = useRouter();
  // The other tabs load ahead of time, but only once the first screen (and the welcome screen over it) is
  // done: fetching four whole screens right at startup slowed the app's opening on phones (owner, Nov 2).
  useEffect(() => {
    let t = 0;
    const later = () => {
      const busy = document.documentElement.hasAttribute("data-welcome-open") || document.documentElement.hasAttribute("data-fog");
      if (busy) return void (t = window.setTimeout(later, 1500));
      // The calendar is not prefetched here: its copy would carry the view from before the person last changed it.
      // Its link fetches on pointer down instead, when the view cookie is read (Cal 1e).
      for (const it of ITEMS) if (it.href !== pathname && it.href !== "/calendar") router.prefetch(it.href, { kind: "full" } as Parameters<typeof router.prefetch>[1]);
    };
    t = window.setTimeout(later, 2500);
    return () => window.clearTimeout(t);
  }, [router, pathname]);
  const navigateWithTransition = useViewTransitionNavigate();
  // The bar's height, for things that must end above it (Today's side calendar on a computer; UI check, Nov 19).
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = navRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    // Set from the observer's own first report (it always gives one), not by measuring here: measuring while the
    // screen is still being put together made the browser lay it out early (part D, about 70 ms on a slowed phone).
    let last = "";
    const ro = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.borderBoxSize?.[0];
      const v = `${Math.round(box ? box.blockSize : el.getBoundingClientRect().height)}px`;
      if (v === last) return;
      last = v;
      root.style.setProperty("--app-nav-h", v);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--app-nav-h");
    };
  }, []);
  const evening = useEveningMode();
  const isAdventure = theme === "adventure";

  const rowRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [highlight, setHighlight] = useState<{ left: number; width: number } | null>(null);
  // Tapped tab, shown as active right away while its screen is still loading.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setPendingHref(null);
  }
  const activePath = pendingHref ?? pathname;

  // Measure the active item's position within the row and slide the
  // highlight box there — kept in sync with `pathname` so it moves at the
  // same moment the screen-level view transition kicks off (see navigate()
  // below), not just when this component happens to re-render.
  useLayoutEffect(() => {
    const activeIndex = navIndex(items, activePath);
    const row = rowRef.current;
    const el = itemRefs.current[activeIndex];
    if (!row || !el) {
      setHighlight(null);
      return;
    }
    const measure = () => {
      const rowRect = row.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      setHighlight({ left: elRect.left - rowRect.left, width: elRect.width });
    };
    measure();
    // Icon size (and therefore item width) changes slightly between
    // active/inactive in Adventure mode, and the row can reflow on resize —
    // recheck on both so the box never drifts out of alignment.
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- items follows orderKey
  }, [activePath, isAdventure, orderKey]);

  // The + button sits right above the Today's Quest tab: publish that tab's
  // centre as --fab-x so the button can line up with it at any width.
  useLayoutEffect(() => {
    const center = itemRefs.current[order.indexOf("/")];
    if (!center) return;
    const place = () => {
      const r = center.getBoundingClientRect();
      document.documentElement.style.setProperty("--fab-x", `${r.left + r.width / 2}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(center);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- order follows orderKey
  }, [isAdventure, orderKey]);

  // Whole screen slides in from the right when moving to a tab further
  // right in the nav order (the order the owner arranged), or from the left when moving to one further
  // left — a low-key sense of spatial direction, layered on the browser's
  // native View Transitions API (progressively enhanced; a plain navigation
  // everywhere else). Scoped with the `data-transition` attribute so it
  // doesn't fight the existing board-detail expand/fade transition, which
  // also animates ::view-transition-old/new(root). Actual promise timing
  // (so the transition animates real content instead of a stale frame) is
  // handled centrally by ViewTransitionProvider.
  function navigate(e: MouseEvent<HTMLAnchorElement>, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let opens-in-new-tab work normally
    // Letting go of a dragged tab isn't a tap.
    if (dragging || justDragged.current) return void e.preventDefault();
    if (href === pathname) {
      // Already there — swallow the tap instead of letting Link perform a
      // real (if same-URL) navigation, which was refetching/flashing the
      // page for no visible benefit and looked like a stray "blip" on
      // repeated taps of the current tab.
      e.preventDefault();
      // Today's Quest tab, tapped while on Today: turn the screen over between day and evening.
      if (href === "/") window.dispatchEvent(new CustomEvent("day-night-flip", { detail: { toEvening: !evening } }));
      return;
    }
    e.preventDefault();
    const fromIndex = navIndex(items, pathname);
    const toIndex = navIndex(items, href);
    const direction = pathname.startsWith("/settings")
      ? "nav-up"
      : fromIndex >= 0 && toIndex >= 0 && toIndex < fromIndex
        ? "nav-back"
        : "nav-forward";
    document.documentElement.setAttribute("data-transition", direction);
    setPendingHref(href);
    navigateWithTransition(href);
  }

  return (
    <nav
      ref={navRef}
      data-hide-when-typing
      data-app-nav
      className="fixed inset-x-0 bottom-0 z-30 flex w-full items-stretch justify-between"
      style={{
        // Full-width bar anchored to the bottom (HANDOFF.md §4) — not a
        // floating pill. Adventure gets the nav-strip.jpg texture tiled
        // horizontally, with a flat colour fallback while it loads/if it
        // fails; Calm keeps the plain card surface.
        background: isAdventure
          ? `#262c23 url("/design/nav-strip.jpg")`
          : "var(--t-card)",
        backgroundSize: isAdventure ? "auto 100%" : undefined,
        backgroundRepeat: isAdventure ? "repeat-x" : undefined,
        borderTop: isAdventure ? "2px solid #5e5233" : "1px solid var(--t-card-border)",
        boxShadow: isAdventure ? "0 -1px 0 rgba(217,180,95,.25), 0 -8px 20px rgba(0,0,0,.35)" : undefined,
        paddingBottom: "max(10px, env(safe-area-inset-bottom))",
        paddingTop: isAdventure ? 9 : 8,
        // AppShell (and therefore this nav) is re-mounted fresh on every
        // route change rather than living in a persistent layout, so
        // without its own name it gets flattened into the page-wide
        // ::view-transition-old/new(root) snapshot pair and visibly
        // slides/fades along with the page content on every tap — which is
        // what reads as "the navbar is buggy". Giving it a stable name
        // pulls it out of that group; see globals.css for the matching
        // rule that keeps it fully static instead of the UA's default
        // crossfade.
        viewTransitionName: "app-bottom-nav",
      }}
    >
      <div ref={rowRef} className="relative mx-auto flex w-full max-w-md items-stretch justify-between px-1 sm:max-w-lg md:max-w-xl">
        {isAdventure && <PerchedOwl name={name} toucan={toucan} />}
        {isAdventure && <ToucanGuide />}
        {highlight && (
          <div
            aria-hidden
            data-nav-highlight
            className="pointer-events-none absolute transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{
              opacity: dragging ? 0 : 1,
              left: highlight.left,
              width: highlight.width,
              top: isAdventure ? 1 : 6,
              bottom: isAdventure ? 1 : 6,
              borderRadius: isAdventure ? 14 : 999,
              zIndex: 0,
              ...(isAdventure
                ? {
                    border: "2px solid var(--t-gold)",
                    background: "linear-gradient(180deg, #7a612d 0%, #4c3d1c 45%, #2c2a19 100%)",
                    boxShadow:
                      "inset 0 0 0 1px rgba(255,235,180,.18), inset 0 1px 0 rgba(255,235,180,.3), inset 0 -8px 14px rgba(0,0,0,.4), 0 0 14px rgba(217,180,95,.3), 0 3px 8px rgba(0,0,0,.5)",
                  }
                : { background: "var(--t-accent-soft)" }),
            }}
          />
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[alongTheBar]}
          onDragStart={() => setDragging(true)}
          onDragCancel={dropped}
          onDragEnd={onDragEnd}
        >
        <SortableContext items={order} strategy={horizontalListSortingStrategy}>
        {items.map((item, i) => {
          const active = onTab(item, activePath);
          const label = isAdventure ? item.adventureLabel : item.calmLabel;

          return (
            <NavSlot key={item.href} id={item.href}>
              {i > 0 && (
                <div
                  aria-hidden
                  className="self-stretch"
                  style={{
                    width: 1,
                    margin: "7px 0",
                    background: isAdventure ? "rgba(214,200,150,.1)" : "var(--t-card-border)",
                  }}
                />
              )}
              <Link
                href={item.href}
                prefetch={false}
                // A finger landing on a tab starts its screen loading before the tap ends.
                onPointerDown={() => router.prefetch(item.href)}
                onClick={(e) => navigate(e, item.href)}
                draggable={false}
                style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none", userSelect: "none" }}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                className={`flex min-h-11 min-w-0 flex-1 flex-col items-center justify-end ${isAdventure ? "gap-1 px-2 pb-1.5 pt-2" : "gap-1 px-1.5 py-1.5"} transition-transform duration-150 hover:scale-105 active:scale-95`}
              >
                {isAdventure ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- static asset from /public, decorative-only nav glyph */}
                    <img
                      src={`/design/${item.adventureIcon}`}
                      alt=""
                      draggable={false}
                      width={38}
                      height={38}
                      style={{
                        display: "block",
                        width: 38,
                        height: 38,
                        objectFit: "contain",
                        filter: active
                          ? "drop-shadow(0 0 6px rgba(242,210,126,.55)) drop-shadow(0 2px 2px rgba(0,0,0,.5))"
                          : "drop-shadow(0 2px 2px rgba(0,0,0,.5)) saturate(.85)",
                        opacity: active ? 1 : 0.88,
                      }}
                    />
                    <span
                      className="max-w-full truncate whitespace-nowrap leading-tight"
                      style={{
                        fontFamily: "var(--font-body)",
                        fontSize: "clamp(12px, 3.4vw, 16px)",
                        fontWeight: active ? 600 : 500,
                        letterSpacing: ".01em",
                        color: active ? "#f6e7c1" : "var(--t-nav-inactive)",
                        textShadow: "0 1px 2px rgba(0,0,0,.6)",
                      }}
                    >
                      {label}
                    </span>
                  </>
                ) : active ? (
                  <>
                    <div className="flex h-9 w-9 items-center justify-center rounded-full">
                      {calmIcon(item.key, "var(--t-accent)")}
                    </div>
                    <span style={{ fontSize: 9, color: "var(--t-accent)", fontWeight: 700, whiteSpace: "nowrap" }}>
                      {label}
                    </span>
                  </>
                ) : (
                  <>
                    {calmIcon(item.key, "var(--t-ink-soft)")}
                    <span style={{ fontSize: 9, color: "var(--t-ink-soft)", whiteSpace: "nowrap" }}>{label}</span>
                  </>
                )}
              </Link>
            </NavSlot>
          );
        })}
        </SortableContext>
        </DndContext>
      </div>
    </nav>
  );
}
