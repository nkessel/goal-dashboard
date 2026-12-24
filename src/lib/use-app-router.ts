"use client";

import { useContext } from "react";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";

/**
 * The app's router (push, replace, refresh, back, prefetch), without redrawing on every navigation.
 * Next 16's `useRouter` also reads the layout's routing context, which changes on every navigation, so every
 * component that called it (each quest card, each calendar day) redrew whenever a screen, the Menu or a board
 * opened. This reads only the router itself, which stays the same object for the whole visit.
 */
export function useAppRouter(): AppRouterInstance {
  const router = useContext(AppRouterContext);
  if (router) return router;
  // While the server draws the page it provides this context from its own copy of Next, so it reads empty here;
  // nothing navigates during that first draw.
  if (typeof window === "undefined") return ON_SERVER;
  throw new Error("useAppRouter: the app router isn't mounted");
}

const nothing = () => {};
const ON_SERVER: AppRouterInstance = { back: nothing, forward: nothing, refresh: nothing, push: nothing, replace: nothing, prefetch: nothing } as unknown as AppRouterInstance;
