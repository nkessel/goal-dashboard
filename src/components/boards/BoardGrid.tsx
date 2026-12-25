"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLongPress } from "@/lib/use-long-press";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useAppRouter as useRouter } from "@/lib/use-app-router";
import { quietSave } from "@/lib/settle-later";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { BoardWithStats } from "@/lib/data/boards";
import { UNCATEGORIZED_ID } from "@/lib/board-ids";
import type { Task } from "@/lib/data/types";
import { boardFolderAction, listBoardOptionsAction, moveTaskToBoardAction, nestBoardAction, reorderBoardsAction, setBoardDreamAction } from "@/app/actions";
import { QuestCardPopup } from "@/components/tasks/QuestCardPopup";
import { QuestMonogram } from "@/components/tasks/QuestMonogram";
import { RollerTrimMark, useRollerTrim } from "./RollerTrim";
import { CreateSheet } from "@/components/layout/LazyParts";
import { EditBoardModal } from "./EditBoardModal";
import { BoardSeal } from "./BoardSeal";
import { nextActionOf } from "@/lib/next-action";
import { fromFeedback } from "@/lib/from-feedback";
import { Fold, useClosing } from "@/components/ui/Fold";
import { sensorOptions, SORTABLE_KEYS } from "@/lib/drag-sensors";

/** Where the Uncategorized card sits among the boards (it has no saved order of its own). */
const LOOSE_KEY = "boards-loose-index";
const FOLDED_KEY = "boards-folded";
const ROWS_KEY = "boards-rows";
/** Height of one quest row in a scroll's list: the roller moves by this much per quest. */
const ROW_PX = 30;

/** Two rolled scrolls, one behind the other: boards inside this board. */
function SubBoardsIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="7" y="3" width="13" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.8" opacity=".55" />
      <rect x="3" y="8" width="13" height="13" rx="1.5" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.9" />
      <path d="M6.5 13h6M6.5 16.5h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <path d="M13.5 7l3 3" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

/** A quest's tiny portrait: its art, or its monogram. */
function QuestDot({ q, size = 20 }: { q: Task; size?: number }) {
  const art = (q.icon_source === "ai" || q.icon_source === "library") && q.icon_key ? q.icon_key : null;
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ width: size, height: size, border: "1px solid #a58c66", background: "#f3e6c8" }}>
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element -- quest portrait
        <img src={art} alt="" className="h-full w-full object-cover" />
      ) : (
        <QuestMonogram id={q.id} title={q.title} size={size} />
      )}
    </span>
  );
}

const QUEST = "quest:";
const BOARD = "board:";

/**
 * Quest boards as rolled scrolls. Each card shows the board's progress, its
 * next few open quests (with their portraits — tap one to open it), the
 * boards inside it, and a + for adding to it. Press and drag a card to
 * reorder; drag a quest onto another board to move it there.
 */
export function BoardGrid({
  boards: initialBoards,
  theme,
  parentBoardId,
  dream = false,
}: {
  boards: BoardWithStats[];
  theme: "calm" | "adventure";
  /** The dream boards in the cloud on the Boards page: soft cloud cards instead of scrolls. */
  dream?: boolean;
  /** Set when this grid is a board's sub-boards, so the reorder also revalidates that board's page. */
  parentBoardId?: string;
}) {
  const router = useRouter();
  const [order, setOrder] = useState<string[] | null>(null);
  const [seen, setSeen] = useState(initialBoards);
  if (seen !== initialBoards) {
    setSeen(initialBoards);
    setOrder(null);
  }
  const byId = new Map(initialBoards.map((b) => [b.id, b]));
  const [looseAt, setLooseAt] = useState<number | null>(null);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(LOOSE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
      if (v !== null && !Number.isNaN(Number(v))) setLooseAt(Number(v));
    } catch {
      /* storage unavailable */
    }
  }, []);
  function baseOrder(): string[] {
    const ids = initialBoards.map((b) => b.id);
    const i = ids.indexOf(UNCATEGORIZED_ID);
    if (i < 0 || looseAt === null) return ids;
    const rest = ids.filter((id) => id !== UNCATEGORIZED_ID);
    rest.splice(Math.min(looseAt, rest.length), 0, UNCATEGORIZED_ID);
    return rest;
  }
  const [menu, setMenu] = useState<{ board: BoardWithStats; x: number; y: number } | null>(null);
  const [nesting, setNesting] = useState<BoardWithStats | null>(null);
  const boards = (order ?? baseOrder()).map((id) => byId.get(id)).filter((b): b is BoardWithStats => !!b);
  const [moved, setMoved] = useState<Record<string, string | null>>({});
  const [active, setActive] = useState<{ kind: "board"; board: BoardWithStats } | { kind: "quest"; quest: Task } | null>(null);
  const [editingBoard, setEditingBoard] = useState<BoardWithStats | null>(null);
  const [openQuest, setOpenQuest] = useState<Task | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  // Rolled-up scrolls (just the title and counts), kept on this device; "Show N more" lists, for this visit.
  const [folded, setFolded] = useState<string[]>([]);
  // How many of a board's other quests show under its next step, set by dragging the scroll's bottom roller
  // (owner, Nov 12–13: "show more and less is archaic… drag the bottom of the scroll to resize"). Kept per device.
  const [rows, setRows] = useState<Record<string, number>>({});
  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(ROWS_KEY) ?? "{}");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
      if (v && typeof v === "object") setRows(v as Record<string, number>);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const saveRows = (id: string, n: number) =>
    setRows((m) => {
      const next = { ...m, [id]: n };
      try {
        window.localStorage.setItem(ROWS_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  useEffect(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(FOLDED_KEY) ?? "[]");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is only readable after hydration
      if (Array.isArray(v)) setFolded(v.filter((x): x is string => typeof x === "string"));
    } catch {
      /* storage unavailable */
    }
  }, []);
  function toggleFold(id: string) {
    setFolded((f) => {
      const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
      try {
        window.localStorage.setItem(FOLDED_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const isAdventure = theme === "adventure";
  const scroll = isAdventure && !dream;
  const soft = dream ? "#5c6f8c" : isAdventure ? "#5a4a30" : "var(--t-ink-soft)";

  const sensors = useSensors(
    useSensor(MouseSensor, sensorOptions({ activationConstraint: { distance: 8 } })),
    useSensor(TouchSensor, sensorOptions({ activationConstraint: { delay: 260, tolerance: 8 } })),
    useSensor(KeyboardSensor, SORTABLE_KEYS)
  );

  // Quests land on whichever board the finger is over; boards sort by nearest centre.
  const collision: CollisionDetection = (args) => {
    if (String(args.active.id).startsWith(QUEST)) {
      const hits = pointerWithin(args).filter((c) => String(c.id).startsWith(BOARD));
      return hits;
    }
    return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith(BOARD)) });
  };

  function onDragStart(e: DragStartEvent) {
    const id = String(e.active.id);
    if (id.startsWith(BOARD)) {
      const b = byId.get(id.slice(BOARD.length));
      if (b) setActive({ kind: "board", board: b });
    } else {
      const q = initialBoards.flatMap((b) => b.openQuests).find((x) => x.id === id.slice(QUEST.length));
      if (q) setActive({ kind: "quest", quest: q });
    }
  }

  function onDragEnd(e: DragEndEvent) {
    setActive(null);
    const a = String(e.active.id);
    // Held and let go without moving (a finger's long press): the board's menu, to open, edit or move it
    // (owner, Nov 12: "long pressing on a card actually open a context menu").
    if (a.startsWith(BOARD) && Math.hypot(e.delta.x, e.delta.y) < 10) {
      const b = initialBoards.find((x) => x.id === a.slice(BOARD.length));
      const ev = e.activatorEvent as (TouchEvent & MouseEvent) | null;
      const pt = ev && "touches" in ev && ev.touches?.[0] ? ev.touches[0] : (ev as MouseEvent | null);
      if (b && !b.isVirtual && ev && typeof TouchEvent !== "undefined" && ev instanceof TouchEvent) {
        setMenu({ board: b, x: pt?.clientX ?? 40, y: pt?.clientY ?? 120 });
        return;
      }
    }
    const over = e.over ? String(e.over.id) : null;
    if (!over) return;
    if (a.startsWith(BOARD)) {
      const ids = boards.map((b) => b.id);
      const from = ids.indexOf(a.slice(BOARD.length));
      const to = ids.indexOf(over.slice(BOARD.length));
      if (from < 0 || to < 0 || from === to) return;
      const next = arrayMove(ids, from, to);
      setOrder(next);
      const loose = next.indexOf(UNCATEGORIZED_ID);
      if (loose >= 0) {
        setLooseAt(loose);
        try {
          window.localStorage.setItem(LOOSE_KEY, String(loose));
        } catch {
          /* storage unavailable */
        }
      }
      const real = (xs: string[]) => xs.filter((id) => id !== UNCATEGORIZED_ID).join();
      if (real(next) === real(ids)) return;
      startTransition(async () => {
        try {
          // The boards already sit in their new order: save quietly, the screen settles once you pause (`lib/settle-later.ts`).
          await quietSave(() => reorderBoardsAction(next.filter((id) => id !== UNCATEGORIZED_ID), parentBoardId, true));
        } catch {
          setOrder(null);
        }
      });
      return;
    }
    const questId = a.slice(QUEST.length);
    const target = over.slice(BOARD.length);
    const from = initialBoards.find((b) => b.openQuests.some((q) => q.id === questId));
    if (!from || from.id === target) return;
    const dest = target === UNCATEGORIZED_ID ? null : target;
    setMoved((m) => ({ ...m, [questId]: target }));
    setError(null);
    startTransition(async () => {
      try {
        // The quest already shows on its new board: save quietly, one refresh once you pause brings the counts.
        await quietSave(() => moveTaskToBoardAction(questId, dest, true));
      } catch (err) {
        setMoved((m) => {
          const n = { ...m };
          delete n[questId];
          return n;
        });
        setError(err instanceof Error ? err.message : "Couldn't move that quest.");
      }
    });
  }

  /** Open quests shown on a board, counting quests just dragged on or off it. */
  function questsOn(board: BoardWithStats): Task[] {
    const own = board.openQuests.filter((q) => !(q.id in moved) || moved[q.id] === board.id);
    const incoming = initialBoards
      .flatMap((b) => (b.id === board.id ? [] : b.openQuests))
      .filter((q) => moved[q.id] === board.id);
    return [...incoming, ...own];
  }

  function card(board: BoardWithStats, dragging = false) {
    const open = questsOn(board);
    // Fog of war: the card shows the board's next step only (the rest is on the board itself).
    const nextStep = nextActionOf(board, open) ?? open[0];
    const href = `/boards/${board.id}`;
    const rule = dream ? "rgba(120,150,190,.25)" : isAdventure ? "rgba(120,90,40,.28)" : "var(--t-card-border)";

    const isFolded = folded.includes(board.id);
    const ink = dream ? "#5f87b8" : isAdventure ? "#8a6116" : "var(--t-accent)";
    // Counts are open quests and boards only (owner, Nov 9): done quests show only when nothing is open.
    const openCount = open.length;
    const boardCount = board.subBoards.length;
    const done = board.doneQuests ?? [];
    const counts = [openCount ? `${openCount} ${openCount === 1 ? "quest" : "quests"}` : "", boardCount ? `${boardCount} ${boardCount === 1 ? "board" : "boards"}` : ""].filter(Boolean).join(" · ") || (done.length ? "✓ all done" : "");
    const firstShown = nextStep ?? (openCount === 0 ? done[0] : undefined);
    const restList = nextStep ? open.filter((q) => q.id !== nextStep.id) : openCount === 0 ? done.slice(1) : [];
    const restDone = openCount === 0;
    const shownRest = Math.min(restList.length, rows[board.id] ?? 0);
    const stop = { onMouseDown: (e: React.MouseEvent) => e.stopPropagation(), onTouchStart: (e: React.TouchEvent) => e.stopPropagation() };

    const body = (
      <div className="flex h-full flex-col px-3 pb-2.5 pt-2.5">
        {/* Header: tap the title to open the board (owner, Nov 13: "clicking on the title of the board opens it");
            the scroll's top roller rolls it up to just its title and counts. */}
        <Link
          href={board.isVirtual ? "/boards" : href}
          draggable={false}
          onClick={(e) => {
            if (board.isVirtual) {
              e.preventDefault();
              toggleFold(board.id);
            }
          }}
          data-fb-name={`Board: ${board.title}`}
          data-board-title
          className="board-title-pad flex w-full items-start gap-1.5 rounded-md pr-7 text-left"
        >
          <span className="mt-[2px]">
            <BoardSeal color={board.color} size={18} />
          </span>
          <span className="min-w-0">
            <span
              dir="auto"
              className={`user-text block leading-tight [overflow-wrap:break-word] [hyphens:auto] ${isAdventure ? "font-display text-[17px] font-semibold sm:text-[19px]" : "text-[15px] font-bold"}`}
              style={{ color: "var(--t-ink)" }}
            >
              {board.title}
              {board.is_private && (
                <span className="ml-1 text-[11px] font-normal" title="Private board">
                  🔒
                </span>
              )}
            </span>
            {counts && (
              <span className="block text-[12px] tabular-nums" style={{ color: openCount === 0 && done.length ? "var(--t-good)" : soft }}>
                {counts}
              </span>
            )}
          </span>
        </Link>

        <Fold open={!isFolded} eager>
          <div className="flex flex-col gap-2 pt-2">
            {/* Sub-boards, each with how many open quests and boards it holds; a tap opens one in place like a folder. */}
            {board.subBoards.length > 0 && (
              <ul className="-mx-1 flex flex-col gap-0.5 border-t pt-1.5" style={{ borderColor: rule }}>
                {board.subBoards.map((sb) => (
                  <SubBoardFolder key={sb.id} sb={sb} soft={soft} rule={rule} dream={dream} onOpenQuest={setOpenQuest} />
                ))}
              </ul>
            )}

            {/* The next step, with a clear way to add a quest to this board. */}
            <div className="-mx-1 flex flex-col border-t pt-1" style={{ borderColor: rule }}>
              <div className="flex items-center gap-1 px-1 pt-0.5">
                <span className="min-w-0 flex-1 truncate whitespace-nowrap text-[10.5px] font-bold uppercase tracking-[.1em]" style={{ color: ink }}>
                  {nextStep ? "Next step" : done.length ? "Done" : "Quests"}
                </span>
                {!board.isVirtual && (
                  <button
                    type="button"
                    {...stop}
                    onClick={() => setAddingTo(board.id)}
                    aria-label={`Add a quest to ${board.title}`}
                    title={`Add a quest to ${board.title}`}
                    className="board-add flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  >
                    <svg width="11" height="11" viewBox="0 0 10 10" fill="none" aria-hidden>
                      <path d="M5 1.2v7.6M1.2 5h7.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
              {firstShown ? (
                <ul className="flex flex-col">
                  {nextStep ? <QuestPreview q={nextStep} disabled={dragging} onOpen={() => setOpenQuest(nextStep)} /> : <DoneRow q={firstShown} onOpen={() => setOpenQuest(firstShown)} />}
                </ul>
              ) : (
                <p className="m-0 px-1 pt-1 text-[12.5px]" style={{ color: soft }}>
                  {dream ? "Nothing here yet." : "No quests yet."}
                </p>
              )}
              {/* The rest of the board's quests, as many as the scroll is pulled open to (its bottom roller). */}
              {shownRest > 0 && (
                <ul className="flex flex-col">
                  {restList.slice(0, shownRest).map((q) => (restDone ? <DoneRow key={q.id} q={q} onOpen={() => setOpenQuest(q)} /> : <QuestPreview key={q.id} q={q} disabled={dragging} onOpen={() => setOpenQuest(q)} />))}
                </ul>
              )}
            </div>

            {board.aspirationCount > 0 && (
              <Link href={href} draggable={false} {...stop} className="flex items-center gap-1 text-[12px]" style={{ color: soft }}>
                <span aria-hidden style={{ color: "#a88a3f" }}>
                  ✧
                </span>
                {board.aspirationCount} {board.aspirationCount === 1 ? "aspiration" : "aspirations"}
              </Link>
            )}
          </div>
        </Fold>
      </div>
    );

    return (
      <div
        onContextMenu={(e) => {
          if (board.isVirtual || dragging || active) return;
          e.preventDefault();
          setMenu({ board, x: e.clientX, y: e.clientY });
        }}
        className={`board-card relative h-full ${scroll ? `board-scroll ${board.isComplete ? "is-complete" : ""}` : ""}`}>
        {scroll && <span aria-hidden className="scroll-rod top scroll-rod-tap" onClick={() => toggleFold(board.id)} />}
        <div
          className={dream ? "dream-card" : scroll ? "scroll-sheet" : "h-full rounded-2xl"}
          style={
            dream || scroll
              ? undefined
              : {
                  background: board.color ?? "var(--t-card)",
                  border: `${board.isComplete ? 2 : 1}px solid ${board.isComplete ? "var(--t-good)" : "var(--t-card-border)"}`,
                }
          }
        >
          {body}
          {!board.isVirtual && (
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
              onClick={() => setEditingBoard(board)}
              title="Edit board"
              aria-label={`Edit ${board.title}`}
              className="board-edit-btn absolute right-2 top-2.5 z-[3] flex h-7 w-7 items-center justify-center rounded-full"
              style={{ color: dream ? "#5f87b8" : isAdventure ? "#8a6116" : "var(--t-ink-soft)" }}
            >
              <PencilIcon />
            </button>
          )}
        </div>
        {scroll && !isFolded && restList.length > 0 ? (
          <ScrollPull
            shown={shownRest}
            total={restList.length}
            onChange={(n) => saveRows(board.id, n)}
            label={`${board.title}: pull to show ${restList.length - shownRest > 0 ? `${restList.length - shownRest} more` : "fewer"} quests`}
          />
        ) : (
          scroll && <span aria-hidden className="scroll-rod bottom" />
        )}
      </div>
    );
  }

  return (
    <>
      {error && (
        <p className="mb-2 rounded-lg px-3 py-2 text-[14px] font-semibold" style={{ background: "var(--t-warn-bg)", color: "var(--t-warn)" }}>
          {error}
        </p>
      )}
      <DndContext id={dream ? "dnd-DreamGrid" : "dnd-BoardGrid"} sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
        <SortableContext items={boards.map((b) => BOARD + b.id)} strategy={rectSortingStrategy}>
          <ul className={`grid items-start gap-x-2 gap-y-3 sm:gap-x-3 ${boards.length === 1 ? "grid-cols-1" : "grid-cols-2 lg:grid-cols-3"}`}>
            {boards.map((board) => (
              <SortableBoard key={board.id} id={board.id} fixed={false} questTarget={active?.kind === "quest"}>
                {card(board)}
              </SortableBoard>
            ))}
          </ul>
        </SortableContext>
        <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }}>
          {active?.kind === "board" ? (
            <div className="rotate-[1.5deg] scale-[1.03]" style={{ filter: "drop-shadow(0 14px 22px rgba(0,0,0,.45))" }}>
              {card(active.board, true)}
            </div>
          ) : active?.kind === "quest" ? (
            <div className="flex max-w-[220px] items-center gap-2 rounded-full px-3 py-1.5 text-[14px] font-semibold parchment" style={{ borderRadius: 999, color: "var(--t-ink)", boxShadow: "0 10px 24px rgba(0,0,0,.45)" }}>
              <QuestDot q={active.quest} size={24} />
              <span className="truncate">{active.quest.title}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {menu && (
        <BoardMenu
          x={menu.x}
          y={menu.y}
          title={menu.board.title}
          nested={!!parentBoardId}
          dream={parentBoardId ? null : dream}
          onClose={() => setMenu(null)}
          onOpen={() => router.push(`/boards/${menu.board.id}`)}
          onEdit={() => setEditingBoard(menu.board)}
          onAdd={() => setAddingTo(menu.board.id)}
          onNest={() => setNesting(menu.board)}
          onDream={() => {
            const id = menu.board.id;
            setError(null);
            setOrder(boards.map((b) => b.id).filter((x) => x !== id));
            startTransition(async () => {
              try {
                await setBoardDreamAction(id, !dream);
                router.refresh();
              } catch (err) {
                setOrder(null);
                setError(err instanceof Error ? err.message : "Couldn't move that board.");
              }
            });
          }}
          onUnnest={() => {
            const id = menu.board.id;
            startTransition(async () => {
              try {
                await nestBoardAction(id, null);
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't move that board.");
              }
            });
          }}
        />
      )}
      {nesting && (
        <NestPicker
          board={nesting}
          isAdventure={isAdventure}
          onClose={() => setNesting(null)}
          onPick={(parentId) => {
            const id = nesting.id;
            setNesting(null);
            setError(null);
            setOrder(boards.map((b) => b.id).filter((x) => x !== id));
            startTransition(async () => {
              try {
                await nestBoardAction(id, parentId);
                router.refresh();
              } catch (err) {
                setOrder(null);
                setError(err instanceof Error ? err.message : "Couldn't move that board.");
              }
            });
          }}
        />
      )}
      {editingBoard && <EditBoardModal board={editingBoard} theme={theme} isDream={parentBoardId ? undefined : dream} onClose={() => setEditingBoard(null)} />}
      {openQuest && (
        <QuestCardPopup
          task={openQuest}
          theme={theme}
          onClose={() => {
            setOpenQuest(null);
            router.refresh();
          }}
        />
      )}
      {addingTo && <CreateSheet kinds={["quest", "subboard"]} boardId={addingTo} theme={theme} onClose={() => setAddingTo(null)} />}
    </>
  );
}

/** A board card in the grid: press and drag to reorder; glows as a drop target while a quest is dragged. */
function SortableBoard({ id, fixed, questTarget, children }: { id: string; fixed: boolean; questTarget: boolean; children: React.ReactNode }) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging, isOver } = useSortable({ id: BOARD + id, disabled: { draggable: fixed, droppable: false } });
  return (
    <li
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-drop-board={fixed || id === UNCATEGORIZED_ID ? undefined : id}
      className="board-sortable cursor-grab touch-manipulation rounded-2xl active:cursor-grabbing"
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
        outline: questTarget && isOver ? "3px solid rgba(242,201,76,.9)" : undefined,
        outlineOffset: 2,
      }}
    >
      {children}
    </li>
  );
}

type FolderContents = Awaited<ReturnType<typeof boardFolderAction>>;

/** A folder's caret: points right when shut, down when open. */
function FolderCaret({ open }: { open: boolean }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 180ms ease" }}>
      <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A board inside a board card. A tap opens it in place like a folder (owner,
 * Nov 6): the boards inside it (which open the same way) and its quests as a
 * list. "See board" beside its name opens the whole board.
 */
function SubBoardFolder({
  sb,
  soft,
  rule,
  dream,
  onOpenQuest,
  nested = false,
}: {
  sb: { id: string; title: string; questCount: number; boardCount?: number };
  soft: string;
  rule: string;
  dream: boolean;
  onOpenQuest: (q: Task) => void;
  nested?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Hold it or right-click it: a small menu with "Open the board" (owner, Nov 12: the "See board" links go).
  const [menuOpen, setMenuOpen] = useState(false);
  const press = useLongPress(() => setMenuOpen(true));
  const [data, setData] = useState<FolderContents | null>(null);
  const [failed, setFailed] = useState(false);
  const [, startLoad] = useTransition();

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !data) {
      setFailed(false);
      startLoad(async () => {
        try {
          setData(await boardFolderAction(sb.id));
        } catch {
          setFailed(true);
        }
      });
    }
  }

  const stop = { onMouseDown: (e: React.MouseEvent) => e.stopPropagation(), onTouchStart: (e: React.TouchEvent) => e.stopPropagation() };
  const empty = data && data.subBoards.length === 0 && data.quests.length === 0;

  return (
    <li className={open || nested ? "w-full min-w-0" : "min-w-0 max-w-full"}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1">
        <button
          type="button"
          {...press.handlers}
          onContextMenu={(e) => {
            // Its own menu, not the board card's around it.
            e.stopPropagation();
            press.handlers.onContextMenu(e);
          }}
          onClick={() => {
            if (press.wasLong()) return;
            toggle();
          }}
          aria-expanded={open}
          aria-haspopup="menu"
          data-fb-name={`Sub-board: ${sb.title}`}
          className={`board-quest flex min-h-[32px] w-full min-w-0 items-center gap-1 rounded-md px-1 py-[2px] text-left text-[12.5px]`}
          style={{ color: "var(--t-ink)", background: open ? (dream ? "rgba(120,150,190,.12)" : "rgba(168,138,63,.14)") : undefined }}
        >
          <span className="shrink-0" style={{ color: soft }}>
            <SubBoardsIcon />
          </span>
          <span className="flex min-w-0 flex-col">
            <span dir="auto" className={`user-text min-w-0 ${open ? "font-semibold [overflow-wrap:break-word]" : "truncate"}`}>{sb.title}</span>
            <span className="text-[11px] leading-tight tabular-nums" style={{ color: soft }}>
              {[sb.questCount ? `${sb.questCount} ${sb.questCount === 1 ? "quest" : "quests"}` : "", sb.boardCount ? `${sb.boardCount} ${sb.boardCount === 1 ? "board" : "boards"}` : ""].filter(Boolean).join(" · ") || "empty"}
            </span>
          </span>
          <span className="shrink-0" style={{ color: soft }}>
            <FolderCaret open={open} />
          </span>
        </button>
        {menuOpen && <SubBoardMenu id={sb.id} title={sb.title} open={open} onToggle={toggle} onClose={() => setMenuOpen(false)} dream={dream} />}
      </div>
      <Fold open={open}>
        <div className="ml-[7px] border-l pb-1 pl-1.5" style={{ borderColor: rule }}>
          {!data && !failed && (
            <p className="m-0 px-1 py-1 text-[12px]" style={{ color: soft, opacity: 0.8 }}>
              Opening…
            </p>
          )}
          {failed && (
            <p className="m-0 px-1 py-1 text-[12px]" style={{ color: soft }}>
              Couldn&apos;t open it.{" "}
              <Link href={`/boards/${sb.id}`} className="underline">
                See board
              </Link>
            </p>
          )}
          {data && (
            <ul className="due-in flex flex-col">
              {data.subBoards.map((k) => (
                <SubBoardFolder key={k.id} sb={k} soft={soft} rule={rule} dream={dream} onOpenQuest={onOpenQuest} nested />
              ))}
              {data.quests.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    {...stop}
                    onClick={() => onOpenQuest(q)}
                    className="board-quest flex min-h-[28px] w-full items-center gap-1.5 rounded-md px-1 py-[3px] text-left text-[13px]"
                    style={{ color: "var(--t-ink)" }}
                    title={q.title}
                  >
                    <QuestDot q={q} size={18} />
                    <span dir="auto" className="user-text min-w-0 flex-1 truncate">{q.title}</span>
                  </button>
                </li>
              ))}
              {(data.doneCount > 0 || data.aspirationCount > 0) && (
                <li className="px-1 pt-0.5 text-[11.5px]" style={{ color: soft }}>
                  {[data.doneCount > 0 ? `✓ ${data.doneCount} done` : "", data.aspirationCount > 0 ? `✧ ${data.aspirationCount} ${data.aspirationCount === 1 ? "aspiration" : "aspirations"}` : ""].filter(Boolean).join(" · ")}
                </li>
              )}
              {empty && data.doneCount === 0 && data.aspirationCount === 0 && (
                <li className="px-1 py-0.5 text-[12px]" style={{ color: soft }}>
                  Nothing here yet.
                </li>
              )}
            </ul>
          )}
        </div>
      </Fold>
    </li>
  );
}

/** A completed quest's row (shown when a board has nothing open). */
function DoneRow({ q, onOpen }: { q: Task; onOpen: () => void }) {
  return (
    <li>
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={onOpen}
        className="board-quest flex min-h-[28px] w-full items-center gap-1.5 rounded-md px-1 py-[3px] text-left text-[13.5px]"
        style={{ color: "var(--t-ink-soft)" }}
        title={q.title}
      >
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: "var(--t-good)" }} aria-hidden>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none">
            <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span dir="auto" className="user-text min-w-0 flex-1 truncate">{q.title}</span>
      </button>
    </li>
  );
}

/** One quest preview row: tap to open it; press and drag to move it to another board. */
function QuestPreview({ q, disabled, onOpen }: { q: Task; disabled: boolean; onOpen: () => void }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: QUEST + q.id, disabled });
  return (
    <li ref={setNodeRef} style={{ opacity: isDragging ? 0.3 : 1 }}>
      <button
        type="button"
        draggable={false}
        {...attributes}
        {...listeners}
        onMouseDown={(e) => {
          listeners?.onMouseDown?.(e);
          e.stopPropagation();
        }}
        onTouchStart={(e) => {
          listeners?.onTouchStart?.(e);
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") return onOpen();
          listeners?.onKeyDown?.(e);
        }}
        onClick={onOpen}
        className="board-quest flex min-h-[28px] w-full touch-manipulation items-center gap-1.5 rounded-md px-1 py-[3px] text-left text-[13.5px]"
        style={{ color: "var(--t-ink)" }}
        title={q.title}
      >
        <QuestDot q={q} />
        <span dir="auto" className="user-text min-w-0 flex-1 truncate">{q.title}</span>
      </button>
    </li>
  );
}

/** Right-click menu for a board card. */
function BoardMenu({
  x,
  y,
  title,
  nested,
  dream,
  onClose,
  onOpen,
  onEdit,
  onAdd,
  onNest,
  onUnnest,
  onDream,
}: {
  x: number;
  y: number;
  title: string;
  nested: boolean;
  /** Top-level boards only: whether this board sits in the dreams cloud (null hides the item). */
  dream: boolean | null;
  onDream: () => void;
  onClose: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onAdd: () => void;
  onNest: () => void;
  onUnnest: () => void;
}) {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (fromFeedback(e)) return;
      if (!(e.target as Element).closest?.("[data-board-menu]")) onClose();
    };
    const key = (e: KeyboardEvent) => !fromFeedback(e) && e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", onClose, true);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);
  const W = 230;
  const left = Math.max(8, Math.min(x, window.innerWidth - W - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - 230));
  const items: [string, string, () => void][] = [
    ["open", "Open board", onOpen],
    ["add", "Add a quest or sub-board", onAdd],
    ["edit", "Edit board", onEdit],
    ["nest", "Nest into another board…", onNest],
    ...(nested ? ([["unnest", "Move to the top level", onUnnest]] as [string, string, () => void][]) : []),
    ...(dream === null ? [] : ([["dream", dream ? "Move to quest boards" : "Move to dreams ☁", onDream]] as [string, string, () => void][])),
  ];
  return createPortal(
    <div
      data-board-menu
      data-menu="board"
      role="menu"
      aria-label={`${title} menu`}
      className="parchment fixed z-[80] flex flex-col overflow-hidden py-1"
      style={{ left, top, width: W, borderRadius: 12, boxShadow: "0 12px 30px rgba(0,0,0,.35)", border: "1px solid #b39a6a" }}
    >
      {items.map(([key, label, fn]) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          data-mi={key}
          onClick={() => {
            onClose();
            fn();
          }}
          className="relative z-[1] min-h-10 px-3.5 text-left text-[14.5px] hover:bg-black/[.06]"
          style={{ color: "var(--t-ink)" }}
        >
          {label}
        </button>
      ))}
    </div>,
    document.body
  );
}

/** Pick the board to nest this one inside. */
function NestPicker({ board, isAdventure, onClose: closeNow, onPick }: { board: BoardWithStats; isAdventure: boolean; onClose: () => void; onPick: (parentId: string) => void }) {
  const { closing, close: onClose } = useClosing(closeNow);
  const [options, setOptions] = useState<{ id: string; label: string }[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    listBoardOptionsAction()
      .then((o) => live && setOptions(o.filter((x) => x.id !== board.id && !x.label.split(" › ").includes(board.title))))
      .catch(() => live && setOptions([]));
    return () => {
      live = false;
    };
  }, [board.id, board.title]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => !fromFeedback(e) && e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const shown = (options ?? []).filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase()));
  return createPortal(
    <div className={`${closing ? "overlay-fade-out pointer-events-none" : "overlay-fade-in"} fixed inset-0 z-[70] flex items-center justify-center p-4`} style={{ background: "var(--t-overlay)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Nest ${board.title} into another board`}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[80vh] w-full max-w-sm flex-col gap-2 p-4 ${isAdventure ? "parchment" : ""}`}
        style={{ borderRadius: 16, background: isAdventure ? undefined : "var(--t-card)" }}
      >
        <h2 className={`relative z-[1] m-0 ${isAdventure ? "font-display text-[19px]" : "text-[16px] font-bold"}`} style={{ color: "var(--t-ink)" }}>
          Nest &ldquo;{board.title}&rdquo; into…
        </h2>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a board"
          className="relative z-[1] h-10 rounded-lg border px-3 text-[15px]"
          style={{ borderColor: "#b39a6a", background: "rgba(255,255,255,.55)", color: "var(--t-ink)" }}
        />
        <ul className="relative z-[1] m-0 flex min-h-0 list-none flex-col overflow-y-auto p-0">
          {options === null ? (
            <li className="px-2 py-2 text-[14px]" style={{ color: "var(--t-ink-soft)" }}>
              Loading boards…
            </li>
          ) : shown.length === 0 ? (
            <li className="px-2 py-2 text-[14px]" style={{ color: "var(--t-ink-soft)" }}>
              No other boards.
            </li>
          ) : (
            shown.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => onPick(o.id)} className="min-h-10 w-full rounded-lg px-2 text-left text-[14.5px] hover:bg-black/[.06]" style={{ color: "var(--t-ink)" }}>
                  {o.label}
                </button>
              </li>
            ))
          )}
        </ul>
        <button type="button" onClick={onClose} className="relative z-[1] h-9 self-end rounded-full px-4 text-[14px] font-semibold hover:bg-black/[.06]" style={{ color: "var(--t-ink)" }}>
          Cancel
        </button>
      </div>
    </div>,
    document.body
  );
}

/**
 * The scroll's bottom roller, as a handle: pull it down to unroll more of the board's quests, push it up to roll
 * them away (owner, Nov 12–13). A tap unrolls three more, or rolls them all back once everything shows.
 */
function ScrollPull({ shown, total, onChange, label }: { shown: number; total: number; onChange: (n: number) => void; label: string }) {
  const [trim] = useRollerTrim();
  const start = useRef<{ y: number; n: number; moved: boolean } | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const n = live ?? shown;
  const clamp = (v: number) => Math.max(0, Math.min(total, v));
  const hidden = total - n;
  return (
    <button
      type="button"
      aria-label={label}
      title={hidden > 0 ? `Pull down to show ${hidden} more` : "Push up to show fewer"}
      data-scroll-pull
      className="scroll-rod bottom scroll-rod-tap scroll-pull"
      style={{ touchAction: "none" }}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { y: e.clientY, n: shown, moved: false };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        const dy = e.clientY - s.y;
        if (Math.abs(dy) > 6) s.moved = true;
        if (s.moved) setLive(clamp(s.n + Math.round(dy / ROW_PX)));
      }}
      onPointerUp={() => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const next = s.moved ? (live ?? s.n) : s.n >= total ? 0 : clamp(s.n + 3);
        setLive(null);
        onChange(next);
      }}
      onPointerCancel={() => {
        start.current = null;
        setLive(null);
      }}
    >
      {hidden > 0 && (
        // "↓ 3 more", lettered on the roller itself: a bare number said nothing about what it counted (owner, Nov 20).
        <span aria-hidden className="scroll-pull-count">
          <RollerTrimMark side="l" trim={trim} />
          <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden>
            <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {hidden} more
          <RollerTrimMark side="r" trim={trim} />
        </span>
      )}
    </button>
  );
}

/** A sub-board's menu, under its row: open the whole board, or open / close it here. */
function SubBoardMenu({ id, title, open, onToggle, onClose, dream }: { id: string; title: string; open: boolean; onToggle: () => void; onClose: () => void; dream: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [onClose]);
  const item = "flex min-h-9 w-full items-center px-3 text-left text-[13.5px] hover:bg-black/[.06]";
  return (
    <div ref={ref} role="menu" aria-label={title} data-menu="sub-board" className="reveal parchment relative z-[5] mt-1 flex w-full flex-col overflow-hidden py-1" style={{ borderRadius: 10, border: "1px solid #b39a6a", boxShadow: "0 8px 20px rgba(0,0,0,.28)" }}>
      <Link href={`/boards/${id}`} role="menuitem" className={item} style={{ color: dream ? "#3f5f88" : "var(--t-ink)" }} onClick={onClose}>
        Open the board ›
      </Link>
      <button type="button" role="menuitem" className={item} style={{ color: "var(--t-ink)" }} onClick={() => (onToggle(), onClose())}>
        {open ? "Close it here" : "Show it here"}
      </button>
    </div>
  );
}
