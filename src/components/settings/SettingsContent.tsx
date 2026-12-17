import { RestartTour } from "@/components/tour/RestartTour";
import { FoldGroup as FxGroup } from "./FoldGroup";
import { ScaleColorSettings } from "@/components/ui/LevelScales";
import Link from "next/link";
import { ToucanWorkshop } from "./ToucanWorkshop";
import { BackpackIcon } from "./BackpackIcon";
import { OwlCage } from "./OwlCage";
import { SecretMissions } from "./SecretMissions";
import { listMissionSteps } from "@/lib/data/missions";
import { EveningRoutineTile } from "./EveningRoutineTile";
import { StatsTile } from "./StatsTile";
import { SetAsDefault } from "./SetAsDefault";
import { PlanningSettings } from "./PlanningSettings";
import { RollerTrimSettings } from "./RollerTrimSettings";
import { DawnSettingsPanel } from "@/components/dawn/DawnSettingsPanel";
import { notFound } from "next/navigation";
import { auth, signOut } from "@/auth";
import { ImportsInboxRow } from "@/components/imports/ImportsInboxRow";
import { countImports } from "@/lib/data/rewards";
import { countWaitingImportCards } from "@/lib/data/import-cards";
import { ImportsWaiting } from "@/components/imports/ImportsWaiting";
import { Avatar } from "@/components/settings/Avatar";
import { ThemeToggle } from "@/components/settings/ThemeToggle";
import { ToucanLookSettings, ToucanSettings } from "@/components/settings/ToucanSettings";
import { ReorderableSections, ReorderableTiles, SectionItem, TileItem } from "@/components/settings/ReorderableSections";
import { PalettePicker } from "@/components/settings/PalettePicker";
import { isPalette, type PaletteKey } from "@/lib/palettes";
import { ExportDataButton } from "@/components/settings/ExportDataButton";
import { PrivacyToggle } from "@/components/settings/PrivacyToggle";
import { SharingSettings } from "@/components/settings/SharingSettings";
import { FamilyScreensSettings } from "@/components/settings/FamilyScreensSettings";
import { PartyViewSettings } from "@/components/social/PartyView";
import { NotificationPrefs } from "@/components/settings/NotificationPrefs";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { SettingsSearch } from "@/components/settings/SettingsSearch";
import { ArrangeTodayLink } from "@/components/settings/ArrangeTodayLink";
import { MissionsTile } from "@/components/settings/MissionsTile";
import { BoltIcon, CoinIcon, DiamondIcon } from "@/components/ui/Icons";
import { InlineNameEditor } from "@/components/settings/InlineNameEditor";
import { CelebrationSettings, FabSettings, FabValue, WelcomeSettings } from "@/components/settings/CelebrationSettings";
import { MenusSettings } from "@/components/settings/MenuLayoutSettings";
import { EveningButtonFxSettings, EveningButtonValue, LoadingSettings, LoadingValue, VictoriesHeaderSettings, VictoriesValue } from "@/components/settings/VisualFxSettings";
import { ConnectCalendar } from "@/components/calendar/ConnectCalendar";
import { isAdmin, countUnreviewed } from "@/lib/data/feedback";
import { ChatIcon } from "@/components/feedback/FeedbackDock";
import { ViewTransitionLink } from "@/components/ui/ViewTransitionLink";
import { getProfileById } from "@/lib/data/profiles";
import { xpToNextLevel } from "@/lib/data/xp";
import { levelCap } from "@/lib/data/bosses";

const ICON_STROKE = { strokeWidth: 1.6, fill: "none" as const };

/** Everything in Settings below its title — shared by the Settings page and the slide-out menu. */
export async function SettingsContent({ userId, open }: { userId: string; open?: string }) {
  const [session, profile, imports, admin, missionSteps, cap, importCards] = await Promise.all([
    auth(),
    getProfileById(userId),
    countImports(userId).catch(() => ({ quests: 0, rewards: 0 })),
    isAdmin(userId),
    listMissionSteps(userId).catch(() => []),
    levelCap(userId).catch(() => 10),
    countWaitingImportCards(userId).catch(() => 0),
  ]);
  const newFeedback = admin ? await countUnreviewed() : 0;
  if (!profile) notFound();
  // ?open= names a section (and maybe one of its groups: "visual-effects.celebrations"); the gears around the app link here.
  const [rawSection, rawGroup] = (open ?? "").split(".");
  // Older links (gears around the app) name sections that now live inside Visual settings or Account.
  const moved: Record<string, [string, string | undefined]> = { "visual-effects": ["visual", rawGroup], theme: ["visual", "theme"], menus: ["visual", rawGroup ?? "layout"], "calendar-sync": ["account", undefined] };
  const [openSection, openGroup] = moved[rawSection] ?? [rawSection, rawGroup];
  const opens = (id: string) => openSection === id;
  const openAppearance = open === "appearance" || opens("theme");
  const isAdventure = profile.theme === "adventure";
  const refillCount = (profile.life_wheel?.inventory?.items ?? []).filter((i) => i.status === "empty").length;
  const iconColor = isAdventure ? "#7a5f2a" : "var(--t-accent)";
  const { level, nextLevel, xpIntoLevel, xpForNextLevel } = xpToNextLevel(profile.total_xp, cap);
  const pct = xpForNextLevel ? Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100)) : 100;
  const themeLabel = isAdventure ? "Adventure" : "Calm (Default)";

  return (
    <>
        {/* Profile header — avatar, name, level + XP bar */}
        <section
          className={`flex flex-col items-center gap-2.5 rounded-2xl p-5 ${isAdventure ? "parchment parchment-framed" : ""}`}
          style={isAdventure ? undefined : { background: "var(--t-card)", border: "1px solid var(--t-card-border)" }}
        >
          <div className="relative" style={{ width: 120, height: 120 }}>
            <Link
              href="/settings/avatar"
              aria-label="Edit avatar"
              className="hover-glow group relative block overflow-hidden rounded-full"
              style={{
                width: 120,
                height: 120,
                border: `3px solid ${isAdventure ? "var(--t-gold)" : iconColor}`,
                boxShadow: isAdventure ? "0 0 0 2px #3a2e14, 0 0 18px rgba(217,180,95,.35), 0 6px 14px rgba(0,0,0,.35)" : undefined,
              }}
            >
              <Avatar profile={profile} size={30} />
              <span
                className="absolute inset-0 flex items-center justify-center gap-1 rounded-full text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                style={{ background: "rgba(20,16,8,.55)" }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M4 20h4L19 9l-4-4L4 16v4z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                Edit
              </span>
            </Link>
            <div
              className="font-display absolute left-1/2 whitespace-nowrap rounded-full px-3.5 py-0.5 text-[15px]"
              style={
                isAdventure
                  ? {
                      bottom: -10,
                      transform: "translateX(-50%)",
                      background: "linear-gradient(180deg, #3f4c39, #222b20)",
                      color: "#f2d27e",
                      border: "2px solid var(--t-gold)",
                      boxShadow: "0 3px 8px rgba(0,0,0,.4)",
                    }
                  : { bottom: -6, transform: "translateX(-50%)", background: iconColor, color: "#fff", border: "2px solid var(--t-card)" }
              }
            >
              {isAdventure ? `Lvl ${level}` : `LV ${level}`}
            </div>
          </div>
          <InlineNameEditor initialName={profile.name ?? session?.user?.email ?? ""} isAdventure={isAdventure} />
          <div className="flex w-full max-w-[240px] flex-col gap-1">
            <div
              className="h-3 overflow-hidden rounded-full"
              style={{ background: isAdventure ? "#1c231b" : "var(--t-card-border)", border: isAdventure ? "1.5px solid var(--t-gold-deep)" : undefined }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${pct}%`,
                  background: isAdventure ? "linear-gradient(90deg, var(--t-gold-deep), var(--t-gold))" : "var(--t-accent)",
                }}
              />
            </div>
            <div
              className="text-center text-[13px] font-medium"
              style={{ color: "var(--t-ink-soft)" }}
            >
              {nextLevel ? `${xpIntoLevel} / ${xpForNextLevel} XP` : `${profile.total_xp} XP · Max level`}
            </div>
          </div>
        </section>

        {/* Find a setting, right under your character (owner, Nov 9: "right below the character info at the top"). */}
        <SettingsSearch isAdventure={isAdventure} />

        {/* One "to sort" entry at a time: the cards first, the older inbox once they're sorted. */}
        {importCards > 0 ? <ImportsWaiting count={importCards} /> : <ImportsInboxRow quests={imports.quests} rewards={imports.rewards} theme={profile.theme} />}

        {admin && (
          <Link
            href="/feedback-review"
            className={`hover-glow flex items-center gap-3 px-3.5 py-3 ${isAdventure ? "parchment" : ""}`}
            style={isAdventure ? { borderRadius: 14 } : { background: "var(--t-card)", border: "1px solid var(--t-card-border)", borderRadius: 14 }}
          >
            <ChatIcon size={24} />
            <span className="flex flex-1 flex-col leading-tight">
              <span className="text-[16px] font-semibold" style={{ color: "var(--t-ink)" }}>
                App feedback
              </span>
              <span className="text-[12.5px]" style={{ color: "var(--t-ink-soft)" }}>
                {newFeedback > 0 ? `${newFeedback} new to review` : "Review what your party would change"}
              </span>
            </span>
            {newFeedback > 0 && (
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[12.5px] font-bold tabular-nums" style={{ background: "#7a2f1f", color: "#fff6e0", border: "1.5px solid #f2d27e" }}>
                {newFeedback}
              </span>
            )}
          </Link>
        )}

        {/* The half-wide tiles: Inventory, the bird's cage (only while the bird rests in it), Power-ups, Rewards and the rest. Drag to reorder. */}
        <ReorderableTiles>
          <TileItem id="inventory">
        <ViewTransitionLink
            href="/settings/inventory"
            className={`hover-glow flex min-w-0 flex-1 basis-0 items-center gap-2.5 px-3.5 py-3 ${isAdventure ? "parchment" : ""}`}
            style={{ ...(isAdventure ? {} : { background: "var(--t-card)", border: "1px solid var(--t-card-border)" }), borderRadius: 14 }}
          >
            <span className="relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: isAdventure ? "rgba(209,161,60,.16)" : "var(--t-accent-soft)" }}>
              <BackpackIcon size={19} />
            </span>
            <span className="relative z-[1] flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-semibold" style={{ color: "var(--t-ink)" }}>
                Inventory
              </span>
              <span className="truncate text-[12.5px]" style={{ color: refillCount ? "#9a3b26" : "var(--t-ink-soft)", fontWeight: refillCount ? 700 : 400 }}>
                {refillCount ? `${refillCount} to refill` : `${(profile.life_wheel?.inventory?.items ?? []).length} items`}
              </span>
            </span>
            <svg className="relative z-[1]" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M9 5l7 7-7 7" stroke="var(--t-ink-soft)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </ViewTransitionLink>
          </TileItem>
          <TileItem id="cage">
            <OwlCage toucan={profile.toucan ?? null} compact />
          </TileItem>
          <TileItem id="power-ups">
          <Link
            href="/power-ups?from=settings"
            prefetch
            className={`hover-glow flex items-center gap-2.5 px-3.5 py-3 ${isAdventure ? "parchment" : ""}`}
            style={isAdventure ? { borderRadius: 14 } : { background: "var(--t-card)", border: "1px solid var(--t-card-border)", borderRadius: 14 }}
          >
            <BoltIcon size={22} />
            <span className="flex flex-col leading-tight">
              <span className="text-[16px] font-semibold" style={{ color: "var(--t-ink)" }}>
                Power-ups
              </span>
              <span className="text-[12.5px]" style={{ color: "var(--t-ink-soft)" }}>
                Quick wins
              </span>
            </span>
          </Link>
          </TileItem>
          <TileItem id="rewards">
          <Link
            href="/rewards?from=settings"
            prefetch
            className={`hover-glow flex items-center gap-2.5 px-3.5 py-3 ${isAdventure ? "parchment" : ""}`}
            style={isAdventure ? { borderRadius: 14 } : { background: "var(--t-card)", border: "1px solid var(--t-card-border)", borderRadius: 14 }}
          >
            <DiamondIcon size={22} />
            <span className="flex flex-col leading-tight">
              <span className="text-[16px] font-semibold" style={{ color: "var(--t-ink)" }}>
                Rewards
              </span>
              <span className="flex items-center gap-1 text-[12.5px] tabular-nums" style={{ color: "var(--t-ink-soft)" }}>
                <CoinIcon size={13} /> {profile.coins ?? 0} coins
              </span>
            </span>
          </Link>
          </TileItem>
          <TileItem id="evening">
            <EveningRoutineTile isAdventure={isAdventure} />
          </TileItem>
          <TileItem id="journal">
          <Link
            href="/journal?from=settings"
            prefetch
            className={`hover-glow flex items-center gap-2.5 px-3.5 py-3 ${isAdventure ? "parchment" : ""}`}
            style={isAdventure ? { borderRadius: 14 } : { background: "var(--t-card)", border: "1px solid var(--t-card-border)", borderRadius: 14 }}
          >
            <span aria-hidden className="text-[20px] leading-none">
              ✒️
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[16px] font-semibold" style={{ color: "var(--t-ink)" }}>
                Journal
              </span>
              <span className="text-[12.5px]" style={{ color: "var(--t-ink-soft)" }}>
                Your entries
              </span>
            </span>
          </Link>
          </TileItem>
          <TileItem id="missions">
            <MissionsTile isAdventure={isAdventure} count={Array.isArray(profile.secret_missions) ? profile.secret_missions.length : 0} open={open === "missions" || opens("secret-missions")}>
              <SecretMissions initial={profile.secret_missions ?? []} steps={missionSteps} />
            </MissionsTile>
          </TileItem>
          <TileItem id="stats">
            <StatsTile isAdventure={isAdventure} />
          </TileItem>
        </ReorderableTiles>

        {/* Expandable settings rows (drag to reorder) */}
        {/* The settings opened most, full size (drag to reorder). */}
        <ReorderableSections>
          <SectionItem id="visual">
          <SettingsRow
            theme={profile.theme}
            id="visual"
            label="Visual settings"
            defaultOpen={opens("visual") || openAppearance}
            rightLabel="Theme · layout · effects"
            icon={<span style={{ fontSize: 14 }}>🎨</span>}
          >
            <div className="flex flex-col gap-2">
              <FxGroup open={openAppearance} id="theme" title="Theme & colours" value={themeLabel} isAdventure={isAdventure}>
            <div className="flex flex-col gap-3">
                <div>
                  <p className="mb-1.5 text-xs" style={{ color: "var(--t-ink-soft)" }}>
                    Calm keeps things quiet and minimal. Adventure turns your day into a battle —
                    bouncier animations, monster icons, and level-up fanfare.
                  </p>
                  <ThemeToggle theme={profile.theme} />
                </div>
                {isAdventure && <PalettePicker current={isPalette((profile.life_wheel as { palette?: unknown } | null)?.palette) ? ((profile.life_wheel as { palette: PaletteKey }).palette) : "forest"} />}
                <ViewTransitionLink
                  href="/settings/avatar"
                  className="hover-glow inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium"
                  style={{
                    background: isAdventure ? "var(--t-gold)" : "var(--t-accent)",
                    color: isAdventure ? "#2a1c10" : "#fff",
                  }}
                >
                  Edit avatar
                </ViewTransitionLink>
              </div>
              </FxGroup>
              <FxGroup open={opens("visual") && openGroup === "layout"} id="layout" title="Layout" value="Editors · menus" isAdventure={isAdventure}>
                <ArrangeTodayLink />
                <MenusSettings isAdventure={isAdventure} openGroup={opens("visual") ? openGroup : undefined} />
              </FxGroup>
              <FxGroup open={opens("visual") && openGroup === "celebrations"} id="celebrations" title="Celebrations" hint="The dust and sparks that fly when you complete a quest." isAdventure={isAdventure}>
                <CelebrationSettings />
              </FxGroup>
              <FxGroup open={opens("visual") && openGroup === "evening-button"} id="evening-button" title="Evening Routine button" value={<EveningButtonValue />} isAdventure={isAdventure}>
                <EveningButtonFxSettings />
              </FxGroup>
              {isAdventure && (
                <FxGroup open={opens("visual") && openGroup === "fab"} id="fab" title="The + button" value={<FabValue />} isAdventure={isAdventure}>
                  <FabSettings />
                </FxGroup>
              )}
              <FxGroup open={opens("visual") && openGroup === "scale-colors"} id="scale-colors" title="Scale colours" hint="The bars for importance, urgency, difficulty and energy, on quest cards and in the editor." isAdventure={isAdventure}>
                <ScaleColorSettings />
              </FxGroup>
              <FxGroup open={opens("visual") && openGroup === "loading"} id="loading" title="While a screen loads" value={<LoadingValue />} isAdventure={isAdventure}>
                <LoadingSettings />
              </FxGroup>
              <FxGroup open={opens("visual") && openGroup === "victories"} id="victories" title="Victories Today, when closed" value={<VictoriesValue />} hint="Tap its title to close it. Its header then shows:" isAdventure={isAdventure}>
                <VictoriesHeaderSettings />
              </FxGroup>
              <p className="m-0 text-xs" style={{ color: "var(--t-ink-soft)" }}>
                Saved on this device.
              </p>
            </div>
          </SettingsRow>
          </SectionItem>
          <SectionItem id="toucan-spirit">
          <SettingsRow id="toucan-spirit"
            theme={profile.theme}
            label="Toucan Spirit"
            rightLabel={`${(profile.toucan?.owned ?? []).length} add-on${(profile.toucan?.owned ?? []).length === 1 ? "" : "s"}`}
            defaultOpen={open === "toucan" || opens("toucan-spirit")}
            icon={<span style={{ fontSize: 14 }}>🦜</span>}
          >
            <ToucanSettings
              initialMode={(((profile.life_wheel as { toucanPrefs?: { mode?: string } } | null)?.toucanPrefs?.mode as "simple" | "lite" | "full" | undefined) ?? "full")}
              initialRetired={(profile.life_wheel as { toucanPrefs?: { retired?: string[] } } | null)?.toucanPrefs?.retired ?? []}
            />
            <div className="mt-2 flex flex-col gap-2">
              <FxGroup id="his-look" title="His look" hint="His speech bubble’s look and when its choices show, how “Talk with me” shows, and how he moves when he shares wisdom." isAdventure={isAdventure}>
                <ToucanLookSettings />
              </FxGroup>
              <FxGroup title="His add-ons" hint="Hats, trinkets and the rest, bought with coins." isAdventure={isAdventure}>
                <ToucanWorkshop initial={profile.toucan ?? null} coins={profile.coins ?? 0} />
              </FxGroup>
            </div>
          </SettingsRow>
          </SectionItem>
          <SectionItem id="welcome-screen">
          <SettingsRow id="welcome-screen" theme={profile.theme} defaultOpen={opens("welcome-screen")} label="Welcome Screen" rightLabel="Check-in · greetings · what's on it" icon={<span style={{ fontSize: 14 }}>🌅</span>}>
            <WelcomeSettings />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="planning">
          <SettingsRow id="dawn-dusk" theme={profile.theme} defaultOpen={opens("dawn-dusk")} label="Morning & evening routines" rightLabel="Morning routine · planned the night before" icon={<span style={{ fontSize: 14 }}>☀️</span>}>
            <DawnSettingsPanel />
          </SettingsRow>

          <SettingsRow id="planning" theme={profile.theme} defaultOpen={opens("planning")} label="Planning & evening" rightLabel="Evening routine · planning steps" icon={<span style={{ fontSize: 14 }}>🗺</span>}>
            <PlanningSettings isAdventure={isAdventure} withPair={admin} />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="boards-look">
          <SettingsRow id="boards-look" theme={profile.theme} defaultOpen={opens("boards-look")} label="Boards" rightLabel="Roller trim" icon={<span style={{ fontSize: 14 }}>▤</span>}>
            <RollerTrimSettings />
          </SettingsRow>
          </SectionItem>
        </ReorderableSections>
        {/* Account and the rest: opened less, so quieter and smaller. */}
        <p className={`m-0 mt-1 px-1 text-[12px] font-bold uppercase tracking-wider`} style={{ color: isAdventure ? "var(--t-cream, #f3e6c4)" : "var(--t-ink-soft)", opacity: 0.8 }}>
          Account & more
        </p>
        <ReorderableSections storageKey="settings-order-more">
          <SectionItem id="account">
          <SettingsRow id="account" quiet
            theme={profile.theme}
            label="Account"
            defaultOpen={opens("account") || opens("calendar-sync")}
            rightLabel={session?.user?.email ?? undefined}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7" />
              </svg>
            }
          >
            <div className="text-xs" style={{ color: "var(--t-ink-soft)" }}>
              Signed in with Google as {session?.user?.email}
            </div>
            <form
              action={async () => {
                "use server";
                await signOut();
              }}
            >
              <button
                type="submit"
                className="hover-glow rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{
                  borderColor: isAdventure ? "var(--t-panel-border)" : "var(--t-card-border)",
                  color: "var(--t-ink)",
                }}
              >
                Sign out
              </button>
            </form>
            <FxGroup id="calendar-sync" open={opens("calendar-sync") || opens("account")} title="Calendar sync" value={session?.googleAccessToken ? "Google Calendar ✓" : "Not connected"} isAdventure={isAdventure}>
            {session?.googleAccessToken ? (
              <p className="text-xs" style={{ color: "var(--t-ink-soft)" }}>
                Your Google Calendar is connected — appointments show on the Calendar view, and scheduling a quest adds it to your calendar too.
                To unlink it, remove Goal Dashboard under Third-party apps in your Google Account.
              </p>
            ) : (
              <ConnectCalendar isAdventure={isAdventure} returnTo="/settings" compact />
            )}
            </FxGroup>
          </SettingsRow>
          </SectionItem>
          <SectionItem id="notifications">
          <SettingsRow id="notifications" quiet
            theme={profile.theme}
            label="Notifications"
            defaultOpen={opens("notifications")}
            icon={<span style={{ fontSize: 14 }}>🔔</span>}
          >
            <Link href="/notifications?from=settings" className="self-start text-[13.5px] font-semibold underline underline-offset-2" style={{ color: "var(--t-ink)" }}>
              See your notifications ›
            </Link>
            <NotificationPrefs level={profile.notify_level ?? "all"} email={profile.notify_email ?? true} />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="family-board">
          <SettingsRow id="family-board" quiet
            theme={profile.theme}
            label="Family board"
            rightLabel="Screens · order"
            defaultOpen={opens("family-board")}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M3 9h18M9 9v11" />
              </svg>
            }
          >
            <FamilyScreensSettings isAdventure={isAdventure} />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="party-view">
          <SettingsRow id="party-view" quiet
            theme={profile.theme}
            label="Guild Hall"
            defaultOpen={opens("party-view")}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <circle cx="8" cy="9" r="3" />
                <circle cx="16" cy="9" r="3" />
                <path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M11 20c0-3 2.2-5 5-5s5 2 5 5" strokeLinecap="round" />
              </svg>
            }
          >
            <PartyViewSettings isAdventure={isAdventure} />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="privacy-security">
          <SettingsRow id="privacy-security" quiet
            theme={profile.theme}
            label="Privacy & Security"
            defaultOpen={opens("privacy-security")}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <rect x="5" y="11" width="14" height="9" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
            }
          >
            <div className="flex flex-col gap-4">
              <SharingSettings initial={profile.share_settings ?? {}} theme={profile.theme} />
              <div className="pt-3" style={{ borderTop: "1px solid var(--t-card-border)" }}>
                <PrivacyToggle initialIsPublic={profile.is_public} theme={profile.theme} />
              </div>
            </div>
          </SettingsRow>
          </SectionItem>
          <SectionItem id="your-data">
          <SettingsRow id="your-data" quiet
            theme={profile.theme}
            label="Your Data"
            defaultOpen={opens("your-data")}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <path d="M12 3v13m0 0-4-4m4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
              </svg>
            }
          >
            <p className="text-xs" style={{ color: "var(--t-ink-soft)" }}>
              Download everything tied to your account — boards, goals, tasks, friends, activity,
              and XP history — as one JSON file.
            </p>
            <ExportDataButton theme={profile.theme} />
          </SettingsRow>
          </SectionItem>
          <SectionItem id="help-support">
          <SettingsRow id="help-support" quiet
            theme={profile.theme}
            label="Help & Support"
            defaultOpen={opens("help-support")}
            icon={
              <svg width="15" height="15" viewBox="0 0 24 24" {...ICON_STROKE} stroke={iconColor}>
                <circle cx="12" cy="12" r="9" />
                <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7" strokeLinecap="round" />
                <path d="M12 17.5h.01" strokeLinecap="round" />
              </svg>
            }
          >
            <RestartTour />
            <p className="text-xs" style={{ color: "var(--t-ink-soft)" }}>
              Something not working, or an idea for the app? Tap the feedback button on any screen, or reach out at{" "}
              <a href="mailto:support@example.com" className="underline" style={{ color: iconColor }}>
                support@example.com
              </a>
              .
            </p>
          </SettingsRow>
          </SectionItem>
        </ReorderableSections>
      {admin && <SetAsDefault />}
    </>
  );
}

