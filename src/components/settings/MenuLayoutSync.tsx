"use client";

import { useEffect } from "react";
import { getMenuLayoutsAction, saveMenuLayoutsAction, type MenuLayouts } from "@/app/actions";
import { fromStartup } from "@/lib/startup";

/** Each browser key, and the event its store listens for. */
const STORES: [key: string, event: string][] = [
  ["menu-layouts", "menu-layouts"],
  ["quest-menu-layout", "quest-menu-layout"],
  ["cal-menu-layout-task", "cal-menu-layout"],
  ["cal-menu-layout-event", "cal-menu-layout"],
  ["quest-editor-layout", "quest-editor-layout"],
];
const EVENTS = [...new Set(STORES.map(([, e]) => e))];

function readLocal(): MenuLayouts {
  const out: MenuLayouts = {};
  for (const [k] of STORES) {
    try {
      const v = localStorage.getItem(k);
      if (v) out[k] = v;
    } catch {
      /* storage unavailable */
    }
  }
  return out;
}
const sig = (m: MenuLayouts) => JSON.stringify(STORES.map(([k]) => m[k] ?? null));

/**
 * The ⋯ menus' arrangement (order, hidden rows) and the quest editor's layout lived in one browser
 * only (owner, Nov 17: "Do the context menu preferences save for my account across all my devices?
 * I think they should"). Like the welcome layout: the account's copy comes in on load (or this
 * browser's goes up, the first time), and every change is saved there a moment later.
 */
export function MenuLayoutSync() {
  useEffect(() => {
    let live = true;
    let last = "";
    let ready = false;
    let timer: number | undefined;
    fromStartup("menuLayouts", getMenuLayoutsAction)
      .then((acct) => {
        if (!live) return;
        const local = readLocal();
        if (acct && STORES.some(([k]) => typeof acct[k] === "string")) {
          last = sig(acct);
          if (sig(local) !== last) {
            for (const [k] of STORES) {
              try {
                const v = acct[k];
                if (typeof v === "string") localStorage.setItem(k, v);
                else localStorage.removeItem(k);
              } catch {
                /* storage unavailable */
              }
            }
            for (const e of EVENTS) window.dispatchEvent(new Event(e));
          }
        } else {
          last = sig(local);
          if (Object.keys(local).length) void saveMenuLayoutsAction(local).catch(() => {});
        }
        ready = true;
      })
      .catch(() => {
        ready = true;
        last = sig(readLocal());
      });
    const onChange = () => {
      if (!ready) return;
      const now = readLocal();
      const s = sig(now);
      if (s === last) return;
      last = s;
      clearTimeout(timer);
      timer = window.setTimeout(() => void saveMenuLayoutsAction(now).catch(() => {}), 900);
    };
    for (const e of EVENTS) window.addEventListener(e, onChange);
    return () => {
      live = false;
      clearTimeout(timer);
      for (const e of EVENTS) window.removeEventListener(e, onChange);
    };
  }, []);
  return null;
}
