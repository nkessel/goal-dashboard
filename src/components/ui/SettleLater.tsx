"use client";

import { useEffect } from "react";
import { useAppRouter } from "@/lib/use-app-router";
import { notePointer, registerSettleRouter, settleNow } from "@/lib/settle-later";

/** Gives `lib/settle-later.ts` the router, and settles quiet saves before a link leaves the screen. */
export function SettleLater() {
  const router = useAppRouter();
  useEffect(() => {
    registerSettleRouter(router);
    const onDown = () => notePointer();
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      try {
        const u = new URL(a.href);
        if (u.origin === location.origin && u.pathname !== location.pathname) settleNow();
      } catch {
        /* not a link we can read */
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("click", onClick, true);
    return () => {
      registerSettleRouter(null);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onClick, true);
    };
  }, [router]);
  return null;
}
