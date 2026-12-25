import { cookies, headers } from "next/headers";
import { habitTicksSeed } from "@/lib/habit-ticks";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { auth, signIn } from "@/auth";
import { DUE_HOURS_COOKIE, byDuePriority, inDueWindow, parseDueHours } from "@/lib/due-soon";
import { LowLightToggle } from "@/components/evening/LowLightToggle";
import { TodayArrange } from "@/components/today/TodayArrange";
import { Suspense } from "react";
import { TodayWithCalendar } from "@/components/today/TodayWithCalendar";
import { TodayCalendarData } from "@/components/today/TodayCalendarData";
import { timedHabitsFrom } from "@/lib/timed-habits";
import { ImportsWaiting } from "@/components/imports/ImportsWaiting";
import { countWaitingImportCards } from "@/lib/data/import-cards";
import { RefreshAt } from "@/components/today/RefreshAt";
import { SectionHeight, ForgetHeight } from "@/components/ui/SectionHeight";
import { SectionStandIn } from "@/components/ui/SectionStandIn";
import { SECTION_HEIGHTS_COOKIE, parseSectionHeights } from "@/lib/section-heights";
import { AppShell } from "@/components/layout/AppShell";
import { TodayTaskBoard } from "@/components/tasks/TodayTaskBoard";
import { VictoriesToday } from "@/components/xp/VictoriesToday";
import { AddTaskForm } from "@/components/tasks/AddTaskForm";
import { XpSummary } from "@/components/xp/XpSummary";
import {
  listOpenTasksForOwnerWithCategory,
  listCompletedTasksForOwner,
  countCompletedTasksForOwner,
} from "@/lib/data/tasks";
import { buildCheckInInit, DRAFT_COOKIE } from "@/lib/checkin-init";
import { getProfileById } from "@/lib/data/profiles";
import { getWeeklyXpEarned, currentWeekStart } from "@/lib/data/xp";
import { listFriendIds } from "@/lib/data/friendships";
import { listClaimedSince } from "@/lib/data/rewards";
import { cleanRepeat } from "@/lib/habit-repeat";
import { listRites, listRiteCompletions, listCompletionsFor, listHabitSkips, listRiteStepChecks, cleanRiteSteps } from "@/lib/data/rites";
import { listJournalEntries } from "@/lib/data/journal";
import { DayNightFlip } from "@/components/evening/DayNightFlip";
import { BeginEveningButton, EveningPromptOr } from "@/components/evening/BeginEveningButton";
import { EveningRites } from "@/components/evening/EveningRites";
import { PlanNudge } from "@/components/plan/PlanNudge";
import { oneStepPerProject } from "@/lib/next-action";
import { listBoardsForOwner } from "@/lib/data/boards";
import { getPlanSession, getWeekChapter, lastPairSession } from "@/lib/data/planning";
import { WeekChapter } from "@/components/plan/WeekChapter";
import { slipMatcher } from "@/lib/streaks";
import { DailyHabits } from "@/components/habits/DailyHabits";
import { appDayKey, listTomorrowQueue, promoteQueuedQuests } from "@/lib/data/tomorrow";
import { getCheckMetrics, latestCheckIns, latestEnergy, listCheckNotesSince } from "@/lib/data/energy";
import { bossesTableExists, getActiveBoss } from "@/lib/data/bosses";

/** Start of a window `n` days back (kept outside render for purity). */
function daysAgoISO(n: number) {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

/** The current time (kept outside render for purity). */
function nowMsOutside() {
  return Date.now();
}

export default async function Home() {
  const session = await auth();

  if (!session?.user) {
    return (
      <div
        data-theme="adventure"
        className="flex min-h-screen flex-col items-center justify-center gap-8 p-8"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-3xl" style={{ color: "var(--t-cream)" }}>
            Goal Dashboard
          </h1>
          <p className="max-w-xs text-sm" style={{ color: "var(--t-cream)", opacity: 0.75 }}>
            Turn your to-do list into a daily quest log — track tasks, earn XP, and share progress
            with friends.
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            // Back to the screen you were last on (remembered in a cookie), or Today.
            let last = (await cookies()).get("last-path")?.value ?? "";
            try {
              if (last.startsWith("%2F")) last = decodeURIComponent(last);
            } catch {}
            await signIn("google", { redirectTo: /^\/[\w\-/?=&%.]*$/.test(last) && !last.startsWith("//") ? last : "/" });
          }}
        >
          <button
            type="submit"
            className="font-display rounded-full px-6 py-3 text-sm font-bold"
            style={{ background: "var(--t-gold)", color: "#3b2a10" }}
          >
            Sign in with Google
          </button>
        </form>
      </div>
    );
  }

  // Opening the app picks up on the screen you were last on (owner, Nov 6: "I keep opening the app
  // and it goes to the board view"). Only a fresh page load does this: tapping Today (a client
  // navigation) or reloading Today stays here, since Today itself is remembered too. The welcome
  // screen shows on any page, so its morning moment is kept.
  {
    const h = await headers();
    const fresh = !h.get("rsc") && !h.get("next-router-state-tree") && (h.get("sec-fetch-dest") ?? "document") === "document";
    if (fresh) {
      let last = (await cookies()).get("last-path")?.value ?? "";
      try {
        if (last.startsWith("%2F")) last = decodeURIComponent(last);
      } catch {}
      // The calendar opens on today (its view is remembered per device on its own).
      if (last.startsWith("/calendar")) last = "/calendar";
      if (last && last !== "/" && /^\/[\w\-/?=&%.]*$/.test(last) && !last.startsWith("//")) redirect(last);
    }
  }

  // Arch 2A (architecture plan step L): the frame draws as soon as the profile is in; each section streams in
  // on its own behind a stand-in of exactly the height it had last time on this device, so nothing jumps.
  // All loaders still start at once (each wait used to queue behind the last, which made Today slow to open);
  // only what last evening's plan changes waits for it to move into Today's Quests first.
  const uid = session.user.id;
  // Quests and sessions put on the calendar without Google (from a chat with Claude, or offline) reach it.
  const gToken = session.googleAccessToken;
  if (gToken) after(() => import("@/lib/data/calendar-sync").then(({ pushMissingGoogleEvents }) => pushMissingGoogleEvents(gToken, uid, new Date(Date.now() + 3 * 86_400_000))).catch(() => {}));
  const promoted = promoteQueuedQuests(uid).catch(() => false);
  const profileP = getProfileById(uid);
  const ritesP = listRites(uid).catch(() => null);
  // Sunday/Monday: nudge toward the weekly ritual; the first days of a month, the monthly one.
  const dayKey = appDayKey();
  const dow = new Date(`${dayKey}T12:00:00Z`).getUTCDay();
  const dom = Number(dayKey.slice(8, 10));
  const nudgeKind: "week" | "month" | null = dom <= 3 ? "month" : dow === 0 || dow === 1 ? "week" : null;
  const dayHabitsP = ritesP.then((rs) => rs?.filter((r) => r.slot === "day") ?? []);
  const lookBack = dayHabitsP.then((hs) => daysAgoISO(hs.some((h) => cleanRepeat(h.repeat)) ? 800 : 120).slice(0, 10));
  const d: TodayData = {
    tasks: promoted.then(() =>
      Promise.all([
        listOpenTasksForOwnerWithCategory(uid),
        listCompletedTasksForOwner(uid, 40),
        listTomorrowQueue(uid).catch(() => null),
      ])
    ),
    // Counting completed quests doesn't wait for last evening's plan.
    questsComplete: countCompletedTasksForOwner(uid),
    profile: profileP,
    xpThisWeek: getWeeklyXpEarned(uid, currentWeekStart()),
    friendIds: listFriendIds(uid),
    // A two-day window; VictoriesToday narrows it to the viewer's own local day.
    misc: Promise.all([
      listClaimedSince(uid, daysAgoISO(2)).catch(() => []),
      ritesP,
      listRiteCompletions(uid, daysAgoISO(2).slice(0, 10)).catch(() => []),
      getActiveBoss(uid),
      bossesTableExists(),
      latestEnergy(uid),
      getCheckMetrics(uid).catch(() => []),
      latestCheckIns(uid, daysAgoISO(2)).catch(() => ({})),
      listCheckNotesSince(uid, daysAgoISO(2)).catch(() => []),
    ]),
    importsWaiting: countWaitingImportCards(uid).catch(() => 0),
    nudgeSession: nudgeKind ? getPlanSession(uid, nudgeKind).catch(() => null) : Promise.resolve(null),
    // The check-in with Mom: on Tuesdays (or once a walk left it half done), then midweek on Fri/Sat.
    pair: getPlanSession(uid, "pair").catch(() => null),
    // This week's big rocks, told as a chapter.
    chapter: profileP.then((pr) => getWeekChapter(uid, pr?.created_at ?? null)).catch(() => null),
    lastPair: lastPairSession(uid).catch(() => null),
    // Habit streaks look back a few months; skips end a streak. Journal entries join today's victories.
    habits: Promise.all([
      Promise.all([dayHabitsP, lookBack]).then(([hs, from]) => (hs.length ? listCompletionsFor(uid, hs.map((h) => h.id), from) : [])),
      lookBack.then((from) => listHabitSkips(uid, from)),
      listJournalEntries(uid, 150).catch(() => null),
      listBoardsForOwner(uid).catch(() => []),
      ritesP.then((rs) => ((rs ?? []).some((h) => cleanRiteSteps(h.steps).length) ? listRiteStepChecks(uid, daysAgoISO(2).slice(0, 10)).catch(() => null) : [])),
    ]),
  };
  const jar = await cookies();
  const draftCookie = jar.get(DRAFT_COOKIE)?.value;
  const dueHours = parseDueHours(jar.get(DUE_HOURS_COOKIE)?.value);
  const heights = parseSectionHeights(jar.get(SECTION_HEIGHTS_COOKIE)?.value);
  const profile = await profileP;
  const theme: "calm" | "adventure" = profile?.theme ?? "adventure";
  const adv = theme === "adventure";
  const ctx: TodayCtx = { d, dayKey, dow, nudgeKind, dueHours, draftCookie, theme };
  /** A section that streams in on its own, behind a stand-in of its last height on this device. */
  const part = (id: string, node: React.ReactNode, className?: string) => (
    <Suspense fallback={<SectionStandIn h={heights[`today.${id}`] ?? DEFAULT_HEIGHTS[id]} adv={adv} className={className} />}>{node}</Suspense>
  );

  return (
    <AppShell userLabel={session.user.email ?? ""} profileId={session.user.id} wide>
      <DayNightFlip
        day={
          <TodayWithCalendar
            dayKey={dayKey}
            calendar={
              <Suspense fallback={<div className="parchment h-[60vh] rounded-2xl opacity-80" aria-label="Loading today's calendar" />}>
                <CalendarSection ctx={ctx} token={gToken} uid={uid} />
              </Suspense>
            }
          >
          <TodayArrange
            parts={{
              stats: part("stats", <StatsSection ctx={ctx} checkIn />),
              plan: <EveningPromptOr>{part("plan", <PlanSection ctx={ctx} />)}</EveningPromptOr>,
              imports: part("imports", <ImportsSection ctx={ctx} />),
              chapter: part("chapter", <ChapterSection ctx={ctx} />),
              evening: <BeginEveningButton />,
              add: (
                <section>
                  <AddTaskForm theme={theme} />
                </section>
              ),
              victories: part("victories", <VictoriesSection ctx={ctx} />),
            }}
            board={part("board", <BoardSection ctx={ctx} />)}
          />
          </TodayWithCalendar>
        }
        evening={part("evening", <EveningSection ctx={ctx} />, "mx-auto w-full max-w-xl")}
      />
    </AppShell>
  );
}

/** Heights of the sections on a device that hasn't opened Today yet (phone-sized, typical). */
const DEFAULT_HEIGHTS: Record<string, number> = { stats: 180, board: 900, victories: 200, evening: 900 };

type TodayData = {
  tasks: Promise<[Awaited<ReturnType<typeof listOpenTasksForOwnerWithCategory>>, Awaited<ReturnType<typeof listCompletedTasksForOwner>>, Awaited<ReturnType<typeof listTomorrowQueue>> | null]>;
  questsComplete: ReturnType<typeof countCompletedTasksForOwner>;
  profile: ReturnType<typeof getProfileById>;
  xpThisWeek: ReturnType<typeof getWeeklyXpEarned>;
  friendIds: ReturnType<typeof listFriendIds>;
  misc: Promise<
    [
      Awaited<ReturnType<typeof listClaimedSince>>,
      Awaited<ReturnType<typeof listRites>> | null,
      Awaited<ReturnType<typeof listRiteCompletions>>,
      Awaited<ReturnType<typeof getActiveBoss>>,
      Awaited<ReturnType<typeof bossesTableExists>>,
      Awaited<ReturnType<typeof latestEnergy>>,
      Awaited<ReturnType<typeof getCheckMetrics>>,
      Awaited<ReturnType<typeof latestCheckIns>>,
      Awaited<ReturnType<typeof listCheckNotesSince>>,
    ]
  >;
  importsWaiting: Promise<number>;
  nudgeSession: Promise<Awaited<ReturnType<typeof getPlanSession>> | null>;
  pair: Promise<Awaited<ReturnType<typeof getPlanSession>> | null>;
  chapter: Promise<Awaited<ReturnType<typeof getWeekChapter>> | null>;
  lastPair: Promise<Awaited<ReturnType<typeof lastPairSession>> | null>;
  habits: Promise<
    [
      Awaited<ReturnType<typeof listCompletionsFor>>,
      Awaited<ReturnType<typeof listHabitSkips>>,
      Awaited<ReturnType<typeof listJournalEntries>> | null,
      Awaited<ReturnType<typeof listBoardsForOwner>>,
      Awaited<ReturnType<typeof listRiteStepChecks>> | null,
    ]
  >;
};
type TodayCtx = { d: TodayData; dayKey: string; dow: number; nudgeKind: "week" | "month" | null; dueHours: ReturnType<typeof parseDueHours>; draftCookie: string | undefined; theme: "calm" | "adventure" };

/** The rites as the habit lists and the evening draw them. */
function riteView(r: NonNullable<Awaited<ReturnType<typeof listRites>>>[number]) {
  return { id: r.id, title: r.title, description: r.description, is_core: r.is_core, xp_value: r.xp_value, slot: r.slot ?? "evening", days: r.days ?? null, due_time: r.due_time ?? null, window_to: r.window_to ?? null, kind: r.kind ?? null, icon_key: r.icon_source ? r.icon_key : null, icon_source: r.icon_source ?? null, coin_value: r.coin_value ?? null, estimate_minutes: r.estimate_minutes ?? null, steps: cleanRiteSteps(r.steps), steps_any: !!r.steps_any, repeat: cleanRepeat(r.repeat) };
}

/** Today's quests sorted into Due soon, Today's Quests and Additional Quests (the board and the evening both use it). */
async function todaysLists(ctx: TodayCtx) {
  const [[openTasks], [, , , projectBoards]] = await Promise.all([ctx.d.tasks, ctx.d.habits]);
  const nowMs = nowMsOutside();
  // Imports wait for approval before they show here at all; quests taken off
  // the Today screen live only on their boards.
  const onToday = openTasks.filter((t) => !t.needs_review);
  // Snoozed for a while: off Today until then.
  const awake = (t: { snoozed_until?: string | null }) => !t.snoozed_until || Date.parse(t.snoozed_until) <= nowMs;
  const wakeAt = onToday.reduce<string | null>((m, t) => (t.snoozed_until && !awake(t) && (!m || t.snoozed_until < m) ? t.snoozed_until : m), null);
  // Due within the reach you chose in Due soon (or missed this past week):
  // these go to the very top of Today on their own, whatever list they're in,
  // what's due next first and past due last.
  const dueTasks = onToday.filter((t) => awake(t) && !t.is_manual_priority && inDueWindow(t.due_at, nowMs, ctx.dueHours) && !t.reward_id).sort(byDuePriority(nowMs));
  const rest = onToday.filter((t) => awake(t) && !dueTasks.includes(t));
  const topPriorities = rest.filter((t) => t.is_manual_priority);
  // Deadlines coming up rise to the top of Additional Quests (due next first,
  // past due after); everything else keeps the order you gave it.
  const dueSoon = (t: { due_at?: string | null }) => {
    if (!t.due_at) return false;
    const ms = Date.parse(t.due_at) - nowMs;
    return ms < 4 * 86_400_000 && ms > -7 * 86_400_000;
  };
  // A project (a board on your matrix) offers just its next step here.
  const extras = oneStepPerProject(rest.filter((t) => !t.is_manual_priority && t.in_additional !== false), projectBoards, openTasks);
  const soon = extras.filter(dueSoon).sort(byDuePriority(nowMs));
  const otherTasks = [...soon, ...extras.filter((t) => !dueSoon(t))];
  return { openTasks, dueTasks, topPriorities, otherTasks, wakeAt };
}

async function StatsSection({ ctx, checkIn }: { ctx: TodayCtx; checkIn: boolean }) {
  const [profile, questsComplete, xpThisWeek, friendIds, [, , , boss, bossesEnabled, lastEnergy, checkMetrics, lastReadings, recentNotes]] = await Promise.all([ctx.d.profile, ctx.d.questsComplete, ctx.d.xpThisWeek, ctx.d.friendIds, ctx.d.misc]);
  if (!profile) return null;
  // Streak slips (Insights) never show in Today's check-in.
  const slipChecks = (profile?.life_wheel?.streaks ?? []).map((s) => slipMatcher(s.word));
  const isSlip = (body: string) => slipChecks.some((f) => f(body));
  const energyToday = lastEnergy && appDayKey(new Date(lastEnergy.created_at)) === appDayKey() ? lastEnergy.level : null;
  // Today's latest reading of each extra check-in metric.
  const metricsToday = Object.fromEntries(
    Object.entries(lastReadings as Record<string, { level: number; at: string }>)
      // Only what was part of the latest check-in: a metric skipped then isn't shown.
      .filter(([, r]) => appDayKey(new Date(r.at)) === appDayKey() && !!lastEnergy && Math.abs(new Date(r.at).getTime() - new Date(lastEnergy.created_at).getTime()) < 120_000)
      .map(([k, r]) => [k, r.level])
  ) as Record<string, number>;
  return (
    <SectionHeight id={checkIn ? "today.stats" : "today.evstats"}>
      <section>
        <XpSummary
          profile={profile}
          stats={{ questsComplete, xpThisWeek, partySize: friendIds.length }}
          boss={boss ? { id: boss.id, level: boss.level, title: boss.title, target: boss.target, progress: boss.progress } : null}
          bossesEnabled={bossesEnabled}
          energyToday={checkIn ? energyToday : undefined}
          energyAt={energyToday !== null ? (lastEnergy?.created_at ?? null) : null}
          checkMetrics={checkMetrics}
          metricsToday={metricsToday}
          checkInInit={buildCheckInInit(profile?.life_wheel, appDayKey(), ctx.draftCookie)}
          notesToday={recentNotes.filter((n) => appDayKey(new Date(n.created_at)) === appDayKey() && !isSlip(n.body)).map((n) => ({ id: n.id, body: n.body, at: n.created_at }))}
        />
      </section>
    </SectionHeight>
  );
}

async function PlanSection({ ctx }: { ctx: TodayCtx }) {
  const [nudgeSession, pair, lastPair] = await Promise.all([ctx.d.nudgeSession, ctx.d.pair, ctx.d.lastPair]);
  const dow = ctx.dow;
  const pairData = (pair?.data ?? {}) as { walkedAt?: string | null; partner?: string; mid?: { doneAt?: string | null } };
  const hadPair = pair || lastPair;
  const pairNudge: "week" | "mid" | null = !hadPair ? null : !pair?.completed_at ? (dow === 2 || pairData.walkedAt ? "week" : null) : (dow === 5 || dow === 6) && !pairData.mid?.doneAt ? "mid" : null;
  // "Waiting for a time" lives on the calendar and with the toucan, not on Today.
  const node = pairNudge ? (
    <PlanNudge kind={pairNudge === "mid" ? "pair-mid" : "pair"} started={!!pairData.walkedAt} partner={pairData.partner || "Mom"} />
  ) : ctx.nudgeKind && !nudgeSession?.completed_at ? (
    <PlanNudge kind={ctx.nudgeKind} started={!!nudgeSession} />
  ) : null;
  return node ? <SectionHeight id="today.plan">{node}</SectionHeight> : <ForgetHeight id="today.plan" />;
}

async function ImportsSection({ ctx }: { ctx: TodayCtx }) {
  const n = await ctx.d.importsWaiting;
  return n > 0 ? (
    <SectionHeight id="today.imports">
      <ImportsWaiting count={n} hideable />
    </SectionHeight>
  ) : (
    <ForgetHeight id="today.imports" />
  );
}

async function ChapterSection({ ctx }: { ctx: TodayCtx }) {
  const chapter = await ctx.d.chapter;
  return chapter ? (
    <SectionHeight id="today.chapter">
      <WeekChapter chapter={chapter} theme={ctx.theme} />
    </SectionHeight>
  ) : (
    <ForgetHeight id="today.chapter" />
  );
}

async function VictoriesSection({ ctx }: { ctx: TodayCtx }) {
  const [[, completedTasks], profile, [recentClaims, rites, riteCompletions], [, , journal]] = await Promise.all([ctx.d.tasks, ctx.d.profile, ctx.d.misc, ctx.d.habits]);
  return (
    <SectionHeight id="today.victories">
      <VictoriesToday
        // A failed quest isn't a victory (it shows its red X on the calendar and in its board's done list).
        tasks={completedTasks.filter((t) => !t.failed_at)}
        claimed={recentClaims.map((r) => ({ id: r.id, title: r.title, claimed_at: r.claimed_at, status: r.status, completed_at: r.completed_at ?? null, bonus_xp: r.bonus_xp ?? 0, bonus_coins: r.bonus_coins ?? 0 }))}
        lastCheckInAt={profile?.last_check_in_at ?? null}
        rites={riteCompletions.flatMap((c) => {
          const r = rites?.find((x) => x.id === c.rite_id);
          return r ? [{ id: c.id, title: r.title, day: c.day, xp: c.xp_awarded }] : [];
        })}
        journal={(journal ?? []).filter((j) => j.created_at >= daysAgoISO(2)).map((j) => ({ id: j.id, body: j.body, kind: j.kind, created_at: j.created_at, xp: j.xp_awarded ?? 0 }))}
        theme={ctx.theme}
      />
    </SectionHeight>
  );
}

async function BoardSection({ ctx }: { ctx: TodayCtx }) {
  const [lists, profile, [, rites], [habitHistory, habitSkips, , projectBoards, stepChecks]] = await Promise.all([todaysLists(ctx), ctx.d.profile, ctx.d.misc, ctx.d.habits]);
  const { dueTasks, topPriorities, otherTasks, wakeAt } = lists;
  const dayKey = ctx.dayKey;
  const theme = ctx.theme;
  const habits = rites?.filter((r) => r.slot === "day").map(riteView) ?? null;
  // The day's habits (owner, Nov 14): core ones plus the ones picked in Prioritize sit in Today's Quests.
  const habitPlanRaw = (profile?.life_wheel as { habitPlan?: { core?: unknown; days?: Record<string, unknown> } } | null | undefined)?.habitPlan;
  const idList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const habitPlan = { core: idList(habitPlanRaw?.core), today: idList(habitPlanRaw?.days?.[dayKey]) };
  const ticksSeed = habitTicksSeed((profile?.life_wheel as { habitTicks?: unknown } | null | undefined)?.habitTicks, dayKey);
  const plannedHabits = [...new Set([...habitPlan.core, ...habitPlan.today])];
  // Your videos to listen to (a board named like "Online learning videos"): offered under walk and drive habits.
  const listenBoard = (projectBoards as { id: string; title: string }[]).find((b) => /learning videos|listen/i.test(b.title)) ?? null;
  const listenHref = listenBoard ? `/boards/${listenBoard.id}` : null;
  const cleaning = profile?.life_wheel?.cleaning ?? null;
  return (
    <SectionHeight id="today.board" className="flex flex-col gap-6">
      {wakeAt && <RefreshAt at={wakeAt} />}
      <TodayTaskBoard
        dueTasks={dueTasks}
        dueHours={ctx.dueHours}
        priorityTasks={topPriorities}
        otherTasks={otherTasks}
        theme={theme}
        between={
          habits && rites?.some((r) => "slot" in r) ? (
            // Daily Habits, with the habits not up today nested in its tray as Additional Habits (owner, Nov 18 and Nov 25).
            <DailyHabits
              ticks={ticksSeed}
              listenHref={listenHref}
              habits={habits}
              completions={habitHistory}
              skips={habitSkips}
              stepChecks={stepChecks ?? []}
              cleaning={cleaning}
              theme={theme}
              planned={plannedHabits}
              core={habitPlan.core}
              nested={<DailyHabits additional ticks={ticksSeed} listenHref={listenHref} habits={habits} completions={habitHistory} skips={habitSkips} stepChecks={stepChecks ?? []} cleaning={cleaning} theme={theme} planned={plannedHabits} core={habitPlan.core} />}
            />
          ) : null
        }
        habitsInToday={
          habits && plannedHabits.length > 0 ? (
            <DailyHabits bare ticks={ticksSeed} listenHref={listenHref} habits={habits} completions={habitHistory} skips={habitSkips} stepChecks={stepChecks ?? []} cleaning={cleaning} theme={theme} planned={plannedHabits} core={habitPlan.core} />
          ) : null
        }
      />
    </SectionHeight>
  );
}

async function EveningSection({ ctx }: { ctx: TodayCtx }) {
  const [lists, [, , tomorrowRows], [, rites, riteCompletions], [, , , , stepChecks]] = await Promise.all([todaysLists(ctx), ctx.d.tasks, ctx.d.misc, ctx.d.habits]);
  const { openTasks, dueTasks, topPriorities } = lists;
  const tomorrow = tomorrowRows?.map((r) => openTasks.find((t) => t.id === r.id) ?? r) ?? null;
  const eveningRites = rites?.filter((r) => r.slot !== "day").map(riteView) ?? null;
  return (
    <SectionHeight id="today.evening" className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <LowLightToggle />
      <StatsSection ctx={ctx} checkIn={false} />
      <EveningRites
        rites={eveningRites}
        completions={riteCompletions.map((c) => ({ rite_id: c.rite_id, day: c.day }))}
        theme={ctx.theme}
        stepChecks={stepChecks ?? []}
        tomorrow={tomorrow}
        todayIds={[...dueTasks, ...topPriorities].map((t) => t.id)}
        openQuests={openTasks.filter((t) => !t.reward_id && !t.needs_review)}
      />
    </SectionHeight>
  );
}

async function CalendarSection({ ctx, token, uid }: { ctx: TodayCtx; token: string | null | undefined; uid: string }) {
  const [profile, [, rites]] = await Promise.all([ctx.d.profile, ctx.d.misc]);
  return (
    <TodayCalendarData
      ownerId={uid}
      token={token}
      dayKey={ctx.dayKey}
      theme={ctx.theme === "adventure" ? "adventure" : "calm"}
      daily={{ settings: ((profile as { scheduler?: Record<string, unknown> | null } | null)?.scheduler ?? null) as never, habits: timedHabitsFrom(rites ?? [], cleanRepeat) }}
    />
  );
}

// The browser tab names the screen you are on (owner, Nov 5).
export const metadata = { title: "Today's Quests" };
