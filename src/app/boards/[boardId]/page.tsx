import { requireSession } from "@/lib/session";
import { AppShell } from "@/components/layout/AppShell";
import { getProfileForRender } from "@/lib/data/profiles";
import { BoardFabMenu } from "@/components/boards/BoardFabMenu";
import { BoardBody, loadBoard } from "@/components/boards/BoardBody";
import { BoardTrail } from "@/components/boards/BoardTrail";
import { UNCATEGORIZED_ID } from "@/lib/board-ids";
import { Suspense } from "react";
import { QuestSpotlight } from "@/components/boards/QuestSpotlight";

export default async function BoardDetailPage({ params }: { params: Promise<{ boardId: string }> }) {
  const { boardId } = await params;
  const session = await requireSession();
  const [data, profile] = await Promise.all([loadBoard(boardId, session.user.id), getProfileForRender(session.user.id)]);
  const theme = profile?.theme ?? "adventure";

  return (
    <AppShell userLabel={session.user.email ?? ""} profileId={session.user.id}>
      <div className="flex flex-col gap-4">
        <Suspense fallback={null}>
          <QuestSpotlight />
        </Suspense>
        <BoardTrail ancestors={data.head.ancestors} current={data.head.title} isAdventure={theme === "adventure"} />
        <BoardBody data={data} theme={theme} arrange mist={false /* the mist is off for now (owner, Nov 16: "it's getting too annoying"); the next step still stands out */} order={profile?.life_wheel?.boardOrders?.[boardId]} />
        {boardId !== UNCATEGORIZED_ID && <BoardFabMenu boardId={boardId} theme={theme} />}
      </div>
    </AppShell>
  );
}

// The browser tab names the screen you are on (owner, Nov 5).
export const metadata = { title: "Quest board" };
