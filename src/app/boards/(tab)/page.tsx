import { requireSession } from "@/lib/session";
import { AppShell, preloadShell } from "@/components/layout/AppShell";
import { SettingsGear } from "@/components/ui/SettingsGear";
import { PageHeader } from "@/components/layout/PageHeader";
import { QuestsTabs } from "@/components/layout/QuestsTabs";
import { CreateBoardForm } from "@/components/boards/CreateBoardForm";
import { BoardGrid } from "@/components/boards/BoardGrid";
import { DreamCloud } from "@/components/boards/DreamCloud";
import { ArchivedQuests, QuestFinder } from "@/components/boards/QuestFinder";
import { dreamBoardIds } from "@/lib/dream-boards";
import { listBoardsWithStatsForOwner } from "@/lib/data/boards";
import { getProfileForRender } from "@/lib/data/profiles";
import { xpToNextLevel } from "@/lib/data/xp";
import { levelCap } from "@/lib/data/bosses";

export default async function BoardsPage() {
  const session = await requireSession();
  preloadShell(session.user.id);
  const [boards, profile] = await Promise.all([
    listBoardsWithStatsForOwner(session.user.id),
    getProfileForRender(session.user.id),
  ]);
  const theme = profile?.theme ?? "adventure";
  const isAdventure = theme === "adventure";
  const dreamIds = dreamBoardIds(profile?.life_wheel as Record<string, unknown> | null, boards);
  const dreams = boards.filter((b) => dreamIds.has(b.id) && !b.isVirtual);
  const scrolls = boards.filter((b) => !dreams.includes(b));
  const level = profile ? xpToNextLevel(profile.total_xp, await levelCap(session.user.id).catch(() => 10)).level : 1;

  return (
    <AppShell userLabel={session.user.email ?? ""} profileId={session.user.id} wide>
      <div className="flex flex-col gap-4">
        {/* The boards' view settings sit behind the app's one gear, top right (owner, Nov 30 [1e961275]). */}
        <div className="relative flex flex-col gap-1">
          <SettingsGear to="boards-look" label="Board view settings" tone={isAdventure ? "adventure" : "calm"} size={28} className="absolute right-0 top-0 z-[3]" />
          <PageHeader isAdventure={isAdventure} title="All Quests" calmTitle="All quests" subtitle="Your quests by board" />
        </div>
        <QuestsTabs active="boards" isAdventure={isAdventure} />

        <QuestFinder isAdventure={isAdventure} />

        <CreateBoardForm theme={theme} />

        {scrolls.length === 0 ? (
          <p
            className="rounded-xl border border-dashed p-4 text-sm"
            style={{
              borderColor: isAdventure ? "rgba(243,233,207,.4)" : "var(--t-ink-soft)",
              color: isAdventure ? "var(--t-cream)" : "var(--t-ink-soft)",
              opacity: isAdventure ? 0.75 : 1,
            }}
          >
            No quest boards yet. Create one to start grouping quests — e.g. &quot;Dreaming&quot;,
            &quot;Startup&quot;, &quot;Daily Tasks&quot;.
          </p>
        ) : (
          <BoardGrid boards={scrolls} theme={theme} />
        )}

        <DreamCloud boards={dreams} theme={theme} />

        <ArchivedQuests isAdventure={isAdventure} />
      </div>
    </AppShell>
  );
}

// The browser tab names the screen you are on (owner, Nov 5).
export const metadata = { title: "All Quests" };
