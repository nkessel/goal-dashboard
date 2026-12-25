import { cookies } from "next/headers";
import { buildCheckInInit, DRAFT_COOKIE } from "@/lib/checkin-init";
import { requireSession } from "@/lib/session";
import { listBoardsForOwner } from "@/lib/data/boards";
import { wheelAreasFrom } from "@/lib/wheel-areas";
import { AppShell, preloadShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { CreateFab } from "@/components/create/CreateFab";
import { InsightsView } from "@/components/insights/InsightsView";
import { ScreenArrange } from "@/components/ui/ScreenArrange";
import { layoutCookie, parseLayoutCookie } from "@/lib/screen-layout";
import { CheckInHub, InsightsChart } from "@/components/insights/CheckInHub";
import { getProfileForRender } from "@/lib/data/profiles";
import { getCheckMetrics, listCheckInsSince, listCheckNotesSince, listEnergySince } from "@/lib/data/energy";
import { appDayKey, appTimeZone } from "@/lib/data/tomorrow";
import { EnergyCheck } from "@/components/xp/EnergyCheck";
import { EventLog } from "@/components/insights/EventLog";
import { DEFAULT_WHEEL, LifeWheel } from "@/components/insights/LifeWheel";
import { listWinsSince } from "@/lib/data/wins";
import { Streaks } from "@/components/insights/Streaks";
import { Rituals } from "@/components/insights/Rituals";
import { cleanRituals } from "@/lib/rituals";
import { slipMatcher } from "@/lib/streaks";
import { listRites, listCompletionsFor, listHabitSkips, cleanRiteSteps } from "@/lib/data/rites";
import { cleanRepeat } from "@/lib/habit-repeat";
import { WheelOfTime } from "@/components/insights/WheelOfTime";
import { cleanWheel } from "@/lib/wheel-of-time";
import { QuickLog } from "@/components/insights/QuickLog";

function trackedList(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 30) : [];
}
function iconMap(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, String(x ?? "")]));
}

export default async function InsightsPage() {
  const session = await requireSession();
  preloadShell(session.user.id);
  const since = new Date(Date.now() - 92 * 86_400_000).toISOString();
  // Everything at once (these used to wait one after another).
  const uid = session.user.id;
  const chartCookie = (await cookies()).get("insights-chart")?.value;
  const profileP = getProfileForRender(uid);
  const habitRowsP = listRites(uid).catch(() => null).then((rs) => (rs ?? []).filter((r) => r.slot === "day"));
  const since120 = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
  const yearAgo = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const [profile, energy, checks, metrics, wins, notes, yearNotes, habitRows, [habitDone, habitSkipped], boards, tagAreas] = await Promise.all([
    profileP,
    listEnergySince(uid, since),
    listCheckInsSince(uid, since),
    getCheckMetrics(uid),
    listWinsSince(uid, since, { fails: true }),
    listCheckNotesSince(uid, since),
    // Streaks look back a year for slips.
    profileP.then((pr) => (pr?.life_wheel?.streaks?.length ? listCheckNotesSince(uid, yearAgo) : [])),
    habitRowsP,
    habitRowsP.then(async (rows): Promise<[{ rite_id: string; day: string }[], { rite_id: string; day: string }[]]> => {
      if (!rows.length) return [[], []];
      const [d, k] = await Promise.all([listCompletionsFor(uid, rows.map((h) => h.id), since120).catch(() => []), listHabitSkips(uid, since120).catch(() => [])]);
      return [d as { rite_id: string; day: string }[], (k ?? []) as { rite_id: string; day: string }[]];
    }),
    listBoardsForOwner(uid).catch(() => []),
    // Tags you use on several quests join the wheel too (as #tag).
    (async () => {
      const { supabaseAdmin } = await import("@/lib/supabase/server");
      const { data } = await supabaseAdmin().from("tasks").select("tags").eq("owner_id", uid).not("tags", "eq", "{}").limit(1000);
      const n = new Map<string, number>();
      for (const r of (data ?? []) as { tags: string[] | null }[]) for (const t of r.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1);
      return [...n.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => `#${t}`);
    })().catch(() => [] as string[]),
  ]);
  const theme = profile?.theme ?? "adventure";
  const isAdventure = theme === "adventure";
  // Streak events stay out of the check-in's chips.
  const streakDefs = profile?.life_wheel?.streaks ?? [];
  const slipChecks = streakDefs.map((d) => slipMatcher(d.word));
  const isSlip = (body: string) => slipChecks.some((f) => f(body));
  // Tracked events and their icons, for the check-in's one-tap row (owner, Dec 6 CK-1..3).
  const lw = (profile?.life_wheel ?? null) as Record<string, unknown> | null;
  const streakNotes = yearNotes.filter((n) => isSlip(n.body)).map((n) => ({ id: n.id, body: n.body, created_at: n.created_at }));
  // Habits join the streaks (counted on the days they're due).
  const habitStreaks = habitRows.map((h) => ({
    id: h.id,
    title: h.title,
    days: (h.days as number[] | null) ?? null,
    icon: h.icon_source ? (h.icon_key ?? null) : null,
    done: habitDone.filter((c) => c.rite_id === h.id).map((c) => c.day),
    skipped: habitSkipped.filter((c) => c.rite_id === h.id).map((c) => c.day),
    // What the habit editor needs, so its card's ⋯ › Edit habit opens the same editor as Today (owner, Nov 9).
    view: { id: h.id, title: h.title, description: h.description, is_core: h.is_core, xp_value: h.xp_value, slot: "day", days: (h.days as number[] | null) ?? null, due_time: h.due_time ?? null, window_to: h.window_to ?? null, kind: h.kind ?? null, icon_key: h.icon_source ? h.icon_key : null, icon_source: h.icon_source ?? null, coin_value: h.coin_value ?? null, estimate_minutes: h.estimate_minutes ?? null, steps: cleanRiteSteps(h.steps), repeat: cleanRepeat(h.repeat) },
  }));
  // The life wheel's readings are kept apart from the chart's metrics.
  const WHEEL = "◎ ";
  // The wheel's areas are your top-level boards.
  const boardAreas = wheelAreasFrom(boards);
  const wheelTopics = (boardAreas.length >= 3 ? [...boardAreas, ...tagAreas] : profile?.life_wheel?.topics?.length ? profile.life_wheel.topics : DEFAULT_WHEEL).slice(0, 12);
  const wheelLast: Record<string, { level: number; at: string }> = {};
  for (const c of checks) if (c.metric.startsWith(WHEEL)) wheelLast[c.metric.slice(WHEEL.length)] = { level: c.level, at: c.created_at };
  const chartChecks = checks.filter((c) => !c.metric.startsWith(WHEEL));
  const allReadings = [...energy.map((e) => ({ metric: "Energy", level: e.level, at: e.created_at, key: `e:${e.id}` })), ...chartChecks.map((c) => ({ metric: c.metric, level: c.level, at: c.created_at, key: c.id ? `c:${c.id}` : undefined }))];
  // Check-ins you archived stay saved but leave the log and the chart (owner, Nov 18).
  const marks = ((profile?.life_wheel as Record<string, unknown> | undefined)?.checkInMarks ?? {}) as { star?: string[]; archived?: string[] };
  const archived = new Set(marks.archived ?? []);
  const readings = allReadings.filter((r) => !r.key || !archived.has(r.key));
  const chartWins = [
    ...wins.filter((w) => w.kind !== "feedback" || (w.xp ?? 0) > 0).map((w) => ({ kind: w.kind, at: w.at, xp: w.xp ?? 0, title: w.title, icon: w.icon ?? null, tone: w.felt ?? null })),
    ...notes.map((n) => ({ kind: "note", at: n.created_at, xp: 0, title: n.body, details: n.details ?? null, tone: n.tone ?? null })),
  ];

  return (
    <AppShell userLabel={session.user.email ?? ""} profileId={session.user.id} wide>
      <div className="flex flex-col gap-4">
        <PageHeader isAdventure={isAdventure} title="Insights" calmTitle="Insights" subtitle="What your check-ins and quests are telling you" />
        {/* Its gear arranges the screen in place: drag the parts, the eye hides one. */}
        <ScreenArrange
          screen="insights"
          name="Insights"
          saved={parseLayoutCookie((await cookies()).get(layoutCookie("insights"))?.value)}
          parts={[
            {
              key: "checkin",
              label: "Check in",
              hint: "Energy and how you're doing",
              node: (
              <section
                aria-label="Check in"
                // A parchment card like the rest of the app, its words in ink rather than cream.
                className={`flex flex-col gap-2 rounded-2xl px-4 py-3.5 ${isAdventure ? "parchment parchment-framed" : ""}`}
                style={{
                  ...(isAdventure ? {} : { background: "var(--t-card)", border: "1px solid var(--t-card-border)" }),
                  ["--t-cream" as string]: "var(--t-ink)",
                  ["--ec-soft" as string]: "var(--t-ink-soft)",
                  ["--ec-chip" as string]: "rgba(120,90,40,.1)",
                  ["--ec-gold" as string]: "#8a6116",
                  ["--ec-line" as string]: "rgba(139,112,64,.45)",
                  ["--ec-value" as string]: "#5a3d12",
                  ["--ec-l" as string]: "30%",
                }}
              >
                <div className="relative z-[1] flex flex-col gap-2">
                <h2 className={`m-0 text-center ${isAdventure ? "font-display text-[20px]" : "text-[16px] font-bold"}`} style={{ color: "var(--t-ink)" }}>
                  Check in
                </h2>
                {/* One tap per tracked event, at the very top (owner, Dec 6 CK-1..3). */}
                <QuickLog zone={appTimeZone()} tracked={trackedList(lw?.trackedEvents)} icons={iconMap(lw?.trackedEventIcons)} today={notes.filter((n) => appDayKey(new Date(n.created_at)) === appDayKey()).map((n) => ({ id: n.id, body: n.body, at: n.created_at }))} />
                {/* A fresh check-in each visit; today's earlier ones are listed under it, with the chart. */}
                <EnergyCheck sleepButton full sleepLink={false} today={null} init={buildCheckInInit(profile?.life_wheel, appDayKey(), (await cookies()).get(DRAFT_COOKIE)?.value)} metrics={metrics} notesToday={notes.filter((n) => appDayKey(new Date(n.created_at)) === appDayKey() && !isSlip(n.body)).map((n) => ({ id: n.id, body: n.body, at: n.created_at }))} />
                <CheckInHub events={notes.filter((n) => appDayKey(new Date(n.created_at)) === appDayKey()).map((n) => ({ id: n.id, body: n.body, at: n.created_at }))} icons={iconMap(lw?.trackedEventIcons)} zone={appTimeZone()} readings={readings} metrics={["Energy", ...metrics]} starred={marks.star ?? []} />
                </div>
              </section>
              ),
            },
            {
              key: "chart",
              label: "Insights chart",
              hint: "Your check-ins, quests and events over time",
              node: <InsightsChart readings={readings} metrics={["Energy", ...metrics]} wins={chartWins} nights={cleanWheel((profile?.life_wheel as Record<string, unknown> | null | undefined)?.wheelOfTime).log} chartOpen={chartCookie?.startsWith("open") ? true : chartCookie === "shut" ? false : undefined} chartHeight={Number(chartCookie?.split(":")[1]) || undefined} />,
            },
            {
              key: "wheel",
              label: "Wheel of Time",
              hint: "Sleep, right effort and hindrances",
              node: (
              <section
                id="wheel-of-time"
                aria-label="Wheel of Time"
                className="flex scroll-mt-4 flex-col gap-2 rounded-2xl px-4 py-3.5"
                style={{ background: "linear-gradient(180deg, rgba(22,24,38,.94), rgba(14,15,24,.94))", border: "1.5px solid rgba(217,180,95,.45)", boxShadow: "0 6px 18px rgba(0,0,0,.35)" }}
              >
                <h2 className={`m-0 ${isAdventure ? "font-display text-[19px]" : "text-[16px] font-bold"}`} style={{ color: "#f2d27e" }}>
                  ☸ Wheel of Time <span className="text-[13px] font-normal" style={{ color: "rgba(239,230,204,.7)" }}>— Right Effort turns it forward, Hindrances turn it back</span>
                </h2>
                <WheelOfTime initial={cleanWheel((profile?.life_wheel as Record<string, unknown> | null | undefined)?.wheelOfTime)} today={appDayKey()} />
              </section>
              ),
            },
            {
              key: "events",
              label: "Events & #tags",
              hint: "Log anything, any time",
              node: (
              <section
                aria-label="Events and tags"
                className="flex flex-col gap-2 rounded-2xl px-4 py-3.5"
                style={{ background: "linear-gradient(180deg, #f6ecd2, #ecdcb4)", border: "1.5px solid rgba(139,112,64,.45)", boxShadow: "0 4px 14px rgba(0,0,0,.25)" }}
              >
                <h2 className={`m-0 ${isAdventure ? "font-display text-[18px]" : "text-[15px] font-bold"}`} style={{ color: "#3b2a14" }}>
                  Events &amp; #tags <span className="text-[13px] font-normal" style={{ color: "#6b5631" }}>— log anything, any time</span>
                </h2>
                <EventLog zone={appTimeZone()} notes={notes.map((n) => ({ id: n.id, body: n.body, created_at: n.created_at, details: n.details ?? null, tone: n.tone ?? null }))} />
              </section>
              ),
            },
            {
              key: "streaks",
              label: "Streaks",
              hint: "Habits you keep, and what you keep away from",
              node: (
              <section
                aria-label="Streaks"
                className="flex flex-col gap-2 rounded-2xl px-4 py-3.5"
                style={{ background: "linear-gradient(180deg, #f6ecd2, #ecdcb4)", border: "1.5px solid rgba(139,112,64,.45)", boxShadow: "0 4px 14px rgba(0,0,0,.25)" }}
              >
                <h2 className={`m-0 ${isAdventure ? "font-display text-[18px]" : "text-[15px] font-bold"}`} style={{ color: "#3b2a14" }}>
                  Streaks <span className="text-[13px] font-normal" style={{ color: "#6b5631" }}>— habits you keep, and what you keep away from · just for you</span>
                </h2>
                <Streaks initial={streakDefs} notes={streakNotes} habits={habitStreaks} />
              </section>
              ),
            },
            {
              key: "rituals",
              label: "Rituals of connection",
              hint: "How long since each, and when you did them",
              node: (
              <section
                aria-label="Rituals of connection"
                className="flex flex-col gap-2 rounded-2xl px-4 py-3.5"
                style={{ background: "linear-gradient(180deg, #f6ecd2, #ecdcb4)", border: "1.5px solid rgba(139,112,64,.45)", boxShadow: "0 4px 14px rgba(0,0,0,.25)" }}
              >
                <h2 className={`m-0 ${isAdventure ? "font-display text-[18px]" : "text-[15px] font-bold"}`} style={{ color: "#3b2a14" }}>
                  Rituals of connection <span className="text-[13px] font-normal" style={{ color: "#6b5631" }}>— how long it&rsquo;s been</span>
                </h2>
                <Rituals initial={cleanRituals((profile?.life_wheel as Record<string, unknown> | null | undefined)?.rituals)} today={appDayKey()} />
              </section>
              ),
            },
            {
              key: "lifewheel",
              label: "Life wheel",
              hint: "How each part of life feels",
              node: (
              <section
                aria-label="Life wheel"
                className="flex flex-col gap-2 rounded-2xl px-4 py-3.5"
                style={{ background: "linear-gradient(180deg, #f6ecd2, #ecdcb4)", border: "1.5px solid rgba(139,112,64,.45)", boxShadow: "0 4px 14px rgba(0,0,0,.25)" }}
              >
                <h2 className={`m-0 ${isAdventure ? "font-display text-[18px]" : "text-[15px] font-bold"}`} style={{ color: "#3b2a14" }}>
                  Life wheel <span className="text-[13px] font-normal" style={{ color: "#6b5631" }}>— how each part of life feels</span>
                </h2>
                <LifeWheel topics={wheelTopics} last={wheelLast} />
              </section>
              ),
            },
            { key: "week", label: "This week", hint: "Quests, XP, energy and check-ins against last week", node: <InsightsView theme={theme} readings={readings} wins={chartWins} part="week" /> },
            { key: "patterns", label: "Patterns", hint: "When your energy peaks and quests get done", node: <InsightsView theme={theme} readings={readings} wins={chartWins} part="patterns" /> },
          ]}
        />
        <CreateFab kinds={["quest", "habit", "rite", "reward", "journal"]} theme={theme} />
      </div>
    </AppShell>
  );
}

// The browser tab names the screen you are on (owner, Nov 5).
export const metadata = { title: "Insights" };
