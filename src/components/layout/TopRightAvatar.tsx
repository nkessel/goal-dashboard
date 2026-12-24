"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import type { Profile } from "@/lib/data/types";
import { Avatar } from "@/components/settings/Avatar";
import { CloseSettingsButton } from "@/components/settings/CloseSettingsButton";
import Link from "next/link";

/** Top-right corner: your avatar opens Settings; inside Settings it turns into
 * the close (X) button, which returns to the screen you came from. */
type AvatarProps = {
  profile: Pick<Profile, "id" | "avatar_color" | "avatar_image_url">;
  isAdventure: boolean;
  label: string;
};
// As last drawn, so a tab's stand-in can show the same corner at once (TI-6D).
let lastAvatar: AvatarProps | null = null;

/** The corner button for a stand-in screen: as last drawn, or nothing until a real screen has drawn one. */
export function StandInAvatar() {
  return lastAvatar ? <TopRightAvatar {...lastAvatar} /> : null;
}

export function TopRightAvatar({ profile, isAdventure, label }: AvatarProps) {
  useEffect(() => {
    lastAvatar = { profile, isAdventure, label };
  }, [profile, isAdventure, label]);
  const pathname = usePathname();
  const router = useRouter();
  // Preload Settings (and the avatar editor) so opening it is instant;
  // re-preload whenever that copy goes stale.
  // Once, after the first screen is done (it used to re-fetch both after every save anywhere in the app,
  // and right at startup, which slowed the app's opening).
  useEffect(() => {
    let t = 0;
    const later = () => {
      const busy = document.documentElement.hasAttribute("data-welcome-open") || document.documentElement.hasAttribute("data-fog");
      if (busy) return void (t = window.setTimeout(later, 1500));
      router.prefetch("/settings", { kind: "full" } as Parameters<typeof router.prefetch>[1]);
    };
    t = window.setTimeout(later, 4000);
    return () => window.clearTimeout(t);
  }, [router]);
  if (pathname.startsWith("/settings")) return <CloseSettingsButton isAdventure={isAdventure} size={40} />;
  return (
    <Link
      href="/settings"
      scroll={false}
      data-owl-cage
      aria-label={`Menu — signed in as ${label}`}
      className="avatar-link flex h-10 w-10 items-center justify-center overflow-hidden rounded-full"
      style={
        pathname === "/"
          ? {
              background: isAdventure ? "rgba(14,18,10,.55)" : "var(--t-card)",
              border: `1.5px solid ${isAdventure ? "rgba(217,180,95,.55)" : "var(--t-card-border)"}`,
            }
          : undefined
      }
    >
      {pathname === "/" ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" stroke={isAdventure ? "var(--t-gold)" : "var(--t-ink)"} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      ) : (
        <Avatar profile={profile} size={10} />
      )}
    </Link>
  );
}
