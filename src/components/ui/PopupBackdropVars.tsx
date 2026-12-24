"use client";

import { useEffect } from "react";
import { popupBackdropCss, useVisualFx } from "@/lib/visual-fx";

/**
 * Behind popups (owner's picks Backdrop 1B and 2A, Dec 24): writes the Visual settings' darken, blur and mist
 * onto the page as CSS variables, which the popup backdrop rule in globals.css reads. Drawn once, in the root layout.
 */
export function PopupBackdropVars() {
  const fx = useVisualFx();
  const { popupDarken, popupBlur, popupMist } = fx;
  useEffect(() => {
    const css = popupBackdropCss({ popupDarken, popupBlur, popupMist });
    const root = document.documentElement;
    for (const [k, v] of Object.entries(css)) root.style.setProperty(k, v);
  }, [popupDarken, popupBlur, popupMist]);
  return null;
}
