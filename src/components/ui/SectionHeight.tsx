"use client";

import { useEffect, useRef } from "react";
import { SECTION_HEIGHTS_COOKIE, formatSectionHeights, parseSectionHeights } from "@/lib/section-heights";

let pending: Record<string, number> = {};
let timer = 0;
function remember(id: string, h: number) {
  pending[id] = h;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    const now = parseSectionHeights(document.cookie.split("; ").find((c) => c.startsWith(`${SECTION_HEIGHTS_COOKIE}=`))?.slice(SECTION_HEIGHTS_COOKIE.length + 1));
    const next = { ...now, ...pending };
    pending = {};
    if (formatSectionHeights(next) === formatSectionHeights(now)) return;
    document.cookie = `${SECTION_HEIGHTS_COOKIE}=${encodeURIComponent(formatSectionHeights(next))}; path=/; max-age=31536000; samesite=lax`;
  }, 800);
}

/**
 * A screen section that streamed in: remembers how tall it is on this device, so the next time the screen
 * opens its stand-in (`SectionStandIn`) is exactly this tall and nothing jumps when it fills (Arch 2A).
 */
export function SectionHeight({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    // Only the height it settles at (folds opened and closed later don't count until they rest).
    const ro = new ResizeObserver(() => remember(id, el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, [id]);
  return (
    <div ref={ref} data-section={id} className={className}>
      {children}
    </div>
  );
}

/** A section with nothing to show this time: its stand-in next time is nothing too. */
export function ForgetHeight({ id }: { id: string }) {
  useEffect(() => remember(id, 0), [id]);
  return null;
}
