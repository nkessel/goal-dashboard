import "server-only";
import { attachStepCounts, stepCountsFor, withStepCounts } from "./steps";
import { supabaseAdmin } from "@/lib/supabase/server";
import { logTaskCompletedActivity } from "./activity";
import type { Task } from "./types";
import type { SequenceState } from "./sequences";

/** Stand-ins take their current assignment's dates; quests waiting in a sequence ride behind the front one. */
async function decorate<T extends Task>(ownerId: string, tasks: T[], sequencesP?: Promise<SequenceState>) {
  const [{ applyStandIns }, { loadSequenceState, applySequences }] = await Promise.all([import("./standins"), import("./sequences")]);
  // Side by side: who waits behind whom doesn't depend on the stand-ins, nor on the quest list, so a caller may
  // start it beside its own query (tabs faster loads, Nov 23).
  const [standIns, sequences] = await Promise.all([applyStandIns(ownerId, tasks), sequencesP ?? loadSequenceState(ownerId)]);
  return applySequences(standIns, sequences);
}

/** Starts loading the sequence links now, beside the caller's own query (it never throws). */
const sequencesEarly = (ownerId: string) => import("./sequences").then(({ loadSequenceState }) => loadSequenceState(ownerId));


export async function listOpenTasksForOwner(ownerId: string): Promise<Task[]> {
  const db = supabaseAdmin();
  const sequencesP = sequencesEarly(ownerId);
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("status", "open")
    .eq("is_aspiration", false)
    // Secret-mission steps stay hidden until sent to Today.
    .or("mission_id.is.null,is_manual_priority.eq.true,in_additional.eq.true")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to list tasks: ${error.message}`);
  return decorate(ownerId, (data ?? []) as Task[], sequencesP);
}

export type TaskWithCategory = Task & {
  /** The title of the board the task's goal belongs to — the "category
   * pill" on the quest/task card (HANDOFF.md §4). Null for a standalone
   * task with no goal. */
  categoryLabel: string | null;
};

/**
 * Same as listOpenTasksForOwner, but also resolves each task's category
 * pill: the title of the board its goal lives on (task -> goal -> board).
 * Used on the Today view, where tasks from many different boards sit in
 * one list, so each card needs to say which board it came from.
 */
export async function listOpenTasksForOwnerWithCategory(ownerId: string): Promise<TaskWithCategory[]> {
  const db = supabaseAdmin();
  const sequencesP = sequencesEarly(ownerId);
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("status", "open")
    .eq("is_aspiration", false)
    // Secret-mission steps stay hidden until sent to Today.
    .or("mission_id.is.null,is_manual_priority.eq.true,in_additional.eq.true")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to list tasks: ${error.message}`);
  const tasks = (data ?? []) as Task[];

  // Board titles are looked up separately: an embedded boards(...) select is
  // ambiguous to PostgREST because other tables also link tasks and boards.
  const boardIds = [...new Set(tasks.map((t) => t.board_id).filter((id): id is string => !!id))];
  // The board titles, the stand-ins and sequences, and the sub-quest counts each need only this list, so they
  // load side by side (they used to wait on each other: tabs faster loads, Nov 23). Same result as before.
  const [boards, decorated, counts] = await Promise.all([
    boardIds.length > 0 ? db.from("boards").select("id, title").in("id", boardIds).then((r) => r.data) : Promise.resolve(null),
    decorate(ownerId, tasks, sequencesP),
    stepCountsFor(ownerId, tasks.map((t) => t.id)),
  ]);
  const titles = new Map<string, string>();
  for (const b of boards ?? []) titles.set(b.id as string, b.title as string);
  // The label goes on from the quest's own board, as before (a stand-in's borrowed dates don't change it).
  const boardOf = new Map(tasks.map((t) => [t.id, t.board_id]));
  return withStepCounts(
    decorated.map((task) => {
      const b = boardOf.get(task.id) ?? null;
      return { ...task, categoryLabel: b ? titles.get(b) ?? null : null };
    }),
    counts
  );
}

/**
 * Persists a new drag-and-drop order for a set of the owner's open tasks
 * (the Today view's pinned-priority list and "other tasks" list reorder
 * independently, so each calls this with just its own ids). Scoped by
 * owner_id as a safety check.
 */
export async function updateTaskOrder(ownerId: string, orderedIds: string[]): Promise<void> {
  const db = supabaseAdmin();
  const results = await Promise.all(
    orderedIds.map((id, index) =>
      db.from("tasks").update({ sort_order: index }).eq("id", id).eq("owner_id", ownerId)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`Failed to reorder tasks: ${failed.error.message}`);
}

/**
 * Sets a task's importance/urgency directly (1-5 each, one decimal place)
 * — used by the draggable Priority Matrix, where dropping a task's dot at
 * a new position maps back to a quadrant coordinate.
 */
export async function updateTaskPriority(
  taskId: string,
  ownerId: string,
  input: { importance: number; urgency: number }
): Promise<Task> {
  const importance = Math.max(0, Math.min(5, Math.round(input.importance * 10) / 10));
  const urgency = Math.max(0, Math.min(5, Math.round(input.urgency * 10) / 10));
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .update({ importance, urgency })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update task priority: ${error.message}`);
  return data;
}

export type MatrixState = "unplotted" | "later" | "hidden" | null;

const MATRIX_MIGRATION_MSG = "The matrix lots need a quick database update first.";

/** Where a quest sits on the matrix screen (see migration 0026). */
export async function setTaskMatrixState(taskIds: string[], ownerId: string, state: MatrixState): Promise<void> {
  if (!taskIds.length) return;
  const db = supabaseAdmin();
  const { error } = await db.from("tasks").update({ matrix_state: state }).in("id", taskIds).eq("owner_id", ownerId);
  if (error) throw new Error(/matrix_state/.test(error.message) ? MATRIX_MIGRATION_MSG : `Failed to move quest: ${error.message}`);
}

/** Drop a quest on the map: set the plotted values and take it out of any lot. */
export async function placeTaskOnMatrix(
  taskId: string,
  ownerId: string,
  values: { importance: number; urgency?: number; effort?: number }
): Promise<void> {
  const r = (n: number) => Math.max(0, Math.min(5, Math.round(n * 10) / 10));
  const patch: Record<string, unknown> = { importance: r(values.importance), matrix_state: null };
  if (values.urgency !== undefined) patch.urgency = r(values.urgency);
  if (values.effort !== undefined) patch.effort = r(values.effort);
  const db = supabaseAdmin();
  let { error } = await db.from("tasks").update(patch).eq("id", taskId).eq("owner_id", ownerId);
  if (error && /matrix_state/.test(error.message)) {
    delete patch.matrix_state;
    ({ error } = await db.from("tasks").update(patch).eq("id", taskId).eq("owner_id", ownerId));
  }
  if (error) throw new Error(`Failed to plot quest: ${error.message}`);
}

/**
 * Full edit of a task's own fields (title/description/importance/urgency/xp)
 * — used by the click-to-edit dialog on a quest card. Does not touch status,
 * scheduling, or icon fields; those have their own dedicated flows.
 */
export async function updateTask(
  taskId: string,
  ownerId: string,
  input: {
    title: string;
    description: string | null;
    importance: number;
    urgency: number;
    xpValue: number;
    /** Undefined leaves the existing estimate untouched; null clears it. */
    estimateMinutes?: number | null;
    /** Undefined leaves the board untouched; null takes it off its board. */
    boardId?: string | null;
    effort?: number;
    /** 0–5 energy it gives back when done. */
    energyGain?: number;
    isAspiration?: boolean;
    /** Undefined leaves these untouched; null clears them. */
    dueAt?: string | null;
    chunkMinutes?: number | null;
    coinValue?: number | null;
    earlyBonusXp?: number | null;
    earlyBonusCoins?: number | null;
    earlyBonusPerDay?: number | null;
    earlyBonusMinDays?: number | null;
    earlyBonusBy?: string | null;
    /** Undefined leaves it untouched. */
    isTiny?: boolean;
  }
): Promise<Task> {
  const importance = Math.max(0, Math.min(5, Math.round(input.importance * 10) / 10));
  const urgency = Math.max(0, Math.min(5, Math.round(input.urgency * 10) / 10));
  const db = supabaseAdmin();
  const run = (withTiny: boolean) => db
    .from("tasks")
    .update({
      ...(withTiny && input.isTiny !== undefined ? { is_tiny: input.isTiny } : {}),
      title: input.title,
      description: input.description,
      importance,
      urgency,
      xp_value: Math.max(0, Math.round(input.xpValue)),
      ...(input.estimateMinutes !== undefined
        ? { estimate_minutes: input.estimateMinutes === null ? null : Math.max(0, Math.round(input.estimateMinutes)) }
        : {}),
      ...(input.boardId !== undefined ? { board_id: input.boardId } : {}),
      ...(input.effort !== undefined ? { effort: Math.max(0, Math.min(5, Math.round(input.effort))) } : {}),
      ...(input.energyGain !== undefined ? { energy_gain: Math.max(0, Math.min(5, Math.round(input.energyGain))) } : {}),
      ...(input.isAspiration !== undefined ? { is_aspiration: input.isAspiration } : {}),
      ...(input.dueAt !== undefined ? { due_at: input.dueAt } : {}),
      ...(input.chunkMinutes !== undefined ? { chunk_minutes: input.chunkMinutes === null ? null : Math.max(1, Math.round(input.chunkMinutes)) } : {}),
      ...(input.coinValue !== undefined ? { coin_value: input.coinValue === null ? null : Math.max(0, Math.round(input.coinValue)) } : {}),
      ...(input.earlyBonusXp !== undefined ? { early_bonus_xp: input.earlyBonusXp === null ? null : Math.max(0, Math.round(input.earlyBonusXp)) } : {}),
      ...(input.earlyBonusCoins !== undefined ? { early_bonus_coins: input.earlyBonusCoins === null ? null : Math.max(0, Math.round(input.earlyBonusCoins)) } : {}),
      ...(input.earlyBonusPerDay !== undefined ? { early_bonus_per_day: input.earlyBonusPerDay === null ? null : Math.max(0, Math.round(input.earlyBonusPerDay)) } : {}),
      ...(input.earlyBonusMinDays !== undefined ? { early_bonus_min_days: input.earlyBonusMinDays === null ? null : Math.max(0, Math.round(input.earlyBonusMinDays)) } : {}),
      ...(input.earlyBonusBy !== undefined ? { early_bonus_by: input.earlyBonusBy } : {}),
    })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .select("*")
    .single();
  let { data, error } = await run(true);
  // Before the tiny-tasks column exists, save everything else.
  if (error && /is_tiny/.test(error.message)) ({ data, error } = await run(false));

  if (error) throw new Error(`Failed to update task: ${error.message}`);
  return data;
}

export async function deleteTask(taskId: string, ownerId: string): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("tasks").delete().eq("id", taskId).eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to delete task: ${error.message}`);
}

export async function listCompletedTasksForOwner(
  ownerId: string,
  limit = 15
): Promise<Task[]> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("status", "completed")
    .order("completed_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Failed to list completed tasks: ${error.message}`);
  return data ?? [];
}

/**
 * Lifetime count of completed tasks — the "Quests Complete" stat on the
 * Today's Quest header. All-time, unlike listCompletedTasksForOwner's
 * recent/limited list (used for the "Victories Today" section).
 */
export async function countCompletedTasksForOwner(ownerId: string): Promise<number> {
  const db = supabaseAdmin();
  const { count, error } = await db
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .eq("status", "completed");

  if (error) throw new Error(`Failed to count completed tasks: ${error.message}`);
  return count ?? 0;
}

export async function setTaskIcon(
  taskId: string,
  ownerId: string,
  input: { iconKey: string | null; iconSource: "monster" | "library" | "ai" }
): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db
    .from("tasks")
    .update({ icon_key: input.iconKey, icon_source: input.iconSource })
    .eq("id", taskId)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to update task icon: ${error.message}`);
}

export type TaskWithBoard = Task & { board_id: string | null };

/**
 * Open tasks with their resolved board id, for the Priority Matrix's
 * board filter. A task's board comes from its goal (goals.board_id) when
 * it has one; standalone tasks (no goal) resolve to board_id: null and
 * show up only under "All boards".
 */
export async function listOpenTasksWithBoardForOwner(
  ownerId: string
): Promise<TaskWithBoard[]> {
  const db = supabaseAdmin();
  const sequencesP = sequencesEarly(ownerId);
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("status", "open")
    .eq("is_aspiration", false)
    .or("mission_id.is.null,is_manual_priority.eq.true,in_additional.eq.true")
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to list tasks: ${error.message}`);
  return decorate(ownerId, ((data ?? []) as Task[]).map((t) => ({ ...t, board_id: t.board_id ?? null })), sequencesP);
}

/** A quest board's own quests (open first, then finished). Its loads run side by side where they can (Dec 24: opening a board waited on ~6 trips in a row). */
export async function listTasksForBoard(boardId: string, ownerId: string): Promise<Task[]> {
  const db = supabaseAdmin();
  const sequencesP = sequencesEarly(ownerId);
  const [{ data, error }, res] = await Promise.all([
    db
      .from("tasks")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("board_id", boardId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    // Quests that live on another board but are linked here too.
    db.from("tasks").select("*").eq("owner_id", ownerId).contains("also_on", [boardId]).neq("board_id", boardId),
  ]);
  if (error) throw new Error(`Failed to list board quests: ${error.message}`);
  let linked: Task[] = [];
  if (!res.error && res.data?.length) {
    const homes = [...new Set((res.data as Task[]).map((t) => t.board_id).filter(Boolean))] as string[];
    const { data: hb } = await db.from("boards").select("id, title").in("id", homes);
    const title = new Map((hb ?? []).map((b) => [b.id as string, b.title as string]));
    linked = (res.data as Task[]).map((t) => ({ ...t, home_board_title: t.board_id ? (title.get(t.board_id) ?? null) : null }));
  }
  const tasks = [...((data ?? []) as Task[]), ...linked];
  // Step counts need only the ids, so they load beside the stand-ins and sequences.
  const [decorated, counts] = await Promise.all([decorate(ownerId, tasks, sequencesP), stepCountsFor(ownerId, tasks.map((t) => t.id))]);
  return withStepCounts(decorated, counts);
}

/** Queue a quest for a background-painted portrait (see PortraitPainter). */
export async function queuePortrait(taskId: string, ownerId: string, prompt: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("tasks")
    .update({ icon_prompt: prompt.slice(0, 400) })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .is("icon_key", null);
  if (error) throw new Error(`Failed to queue a portrait: ${error.message}`);
}

/** Quests on no board — the stand-in "Uncategorized" board. */
export async function listUnboardedTasks(ownerId: string): Promise<Task[]> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .is("board_id", null)
    .is("reward_id", null)
    .is("mission_id", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw new Error(`Failed to list uncategorized quests: ${error.message}`);
  return attachStepCounts((data ?? []) as Task[], ownerId);
}

export async function listTasksForGoal(goalId: string): Promise<Task[]> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("goal_id", goalId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Failed to list goal subtasks: ${error.message}`);
  return data ?? [];
}

export async function createTask(
  ownerId: string,
  input: {
    title: string;
    description?: string;
    importance?: number;
    urgency?: number;
    xpValue?: number;
    goalId?: string | null;
    boardId?: string | null;
    effort?: number;
    energyGain?: number;
    color?: string;
    estimateMinutes?: number | null;
    iconKey?: string | null;
    iconSource?: "monster" | "library" | "ai";
    /** Straight into Today's Battle (skips the 3-quest cap — used for reward stacks). */
    isManualPriority?: boolean;
    rewardId?: string | null;
    lockedByTaskId?: string | null;
    isPowerUp?: boolean;
    dueAt?: string | null;
    chunkMinutes?: number | null;
    coinValue?: number | null;
    earlyBonusXp?: number | null;
    earlyBonusCoins?: number | null;
    earlyBonusPerDay?: number | null;
    earlyBonusMinDays?: number | null;
    earlyBonusBy?: string | null;
    isTiny?: boolean;
  }
): Promise<Task> {
  const db = supabaseAdmin();
  const run = (withTiny: boolean) => db
    .from("tasks")
    .insert({
      ...(withTiny && input.isTiny ? { is_tiny: true } : {}),
      ...(input.isManualPriority ? { is_manual_priority: true } : {}),
      ...(input.rewardId ? { reward_id: input.rewardId } : {}),
      ...(input.lockedByTaskId ? { locked_by_task_id: input.lockedByTaskId } : {}),
      ...(input.isPowerUp ? { is_power_up: true } : {}),
      ...(input.dueAt ? { due_at: input.dueAt } : {}),
      ...(input.chunkMinutes ? { chunk_minutes: Math.max(1, Math.round(input.chunkMinutes)) } : {}),
      // New quests are worth 15 XP and a coin unless said otherwise (owner, Nov 4).
      coin_value: input.coinValue === undefined ? 1 : input.coinValue === null ? null : Math.max(0, Math.round(input.coinValue)),
      ...(input.earlyBonusXp != null ? { early_bonus_xp: Math.max(0, Math.round(input.earlyBonusXp)) } : {}),
      ...(input.earlyBonusCoins ? { early_bonus_coins: Math.max(0, Math.round(input.earlyBonusCoins)) } : {}),
      ...(input.earlyBonusPerDay ? { early_bonus_per_day: Math.max(0, Math.round(input.earlyBonusPerDay)) } : {}),
      ...(input.earlyBonusMinDays != null ? { early_bonus_min_days: Math.max(0, Math.round(input.earlyBonusMinDays)) } : {}),
      ...(input.earlyBonusBy ? { early_bonus_by: input.earlyBonusBy } : {}),
      ...(input.iconKey ? { icon_key: input.iconKey, icon_source: input.iconSource ?? "library" } : {}),
      owner_id: ownerId,
      goal_id: input.goalId || null,
      ...(input.boardId ? { board_id: input.boardId } : {}),
      ...(input.effort ? { effort: Math.max(0, Math.min(5, Math.round(input.effort))) } : {}),
      ...(input.energyGain ? { energy_gain: Math.max(0, Math.min(5, Math.round(input.energyGain))) } : {}),
      title: input.title,
      description: input.description || null,
      importance: input.importance ?? 0,
      urgency: input.urgency ?? 0,
      xp_value: input.xpValue ?? 15,
      color: input.color || null,
      estimate_minutes:
        input.estimateMinutes === undefined || input.estimateMinutes === null
          ? null
          : Math.max(0, Math.round(input.estimateMinutes)),
    })
    .select("*")
    .single();
  let { data, error } = await run(true);
  // Before the tiny-tasks column exists, it's made as a standard quest.
  if (error && /is_tiny/.test(error.message)) ({ data, error } = await run(false));

  if (error) throw new Error(`Failed to create task: ${error.message}`);
  return data;
}

/**
 * Toggle whether a task sits in the manually curated top-1-to-3 list.
 * Enforces the 3-item cap when turning it on. Throws if already full.
 */
export async function setManualPriority(
  taskId: string,
  ownerId: string,
  value: boolean
): Promise<Task> {
  const db = supabaseAdmin();
  // Joining Today's Quests puts it at the bottom of the list.
  let sortOrder: number | undefined;
  if (value) {
    const { data: last } = await db
      .from("tasks")
      .select("sort_order")
      .eq("owner_id", ownerId)
      .eq("status", "open")
      .eq("is_manual_priority", true)
      .neq("id", taskId)
      .order("sort_order", { ascending: false })
      .limit(1);
    sortOrder = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;
  }

  const { data, error } = await db
    .from("tasks")
    .update({ is_manual_priority: value, ...(sortOrder !== undefined ? { sort_order: sortOrder } : {}) })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update task priority: ${error.message}`);
  return data;
}

/** Put a quest at the very top of Today's Quests, even past the usual three. */
export async function pinToTopOfToday(taskId: string, ownerId: string): Promise<void> {
  const db = supabaseAdmin();
  const { data: top } = await db
    .from("tasks")
    .select("sort_order")
    .eq("owner_id", ownerId)
    .eq("status", "open")
    .order("sort_order", { ascending: true })
    .limit(1);
  const first = (top?.[0]?.sort_order as number | undefined) ?? 0;
  const patch: Record<string, unknown> = { is_manual_priority: true, sort_order: first - 1, in_additional: true };
  let { error } = await db.from("tasks").update(patch).eq("id", taskId).eq("owner_id", ownerId);
  if (error && /in_additional/.test(error.message)) {
    delete patch.in_additional;
    ({ error } = await db.from("tasks").update(patch).eq("id", taskId).eq("owner_id", ownerId));
  }
  if (error) throw new Error(`Couldn't add it to today: ${error.message}`);
}

/**
 * Mark a task complete, optionally backdated (retroactive completion).
 * Defaults to "now" when no completedAt is supplied.
 */
/**
 * Mark a quest done. Only an open (or failed) quest changes, in one step, so of two saves racing each other only
 * one finishes it and pays: the other gets null (it was already done). A failed quest finished after all stops
 * being failed, so undoing it later takes its XP back.
 */
export async function completeTask(
  taskId: string,
  ownerId: string,
  completedAt?: string
): Promise<Task | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .update({
      status: "completed",
      completed_at: completedAt || new Date().toISOString(),
      // When it was recorded (and paid): a quest finished yesterday but logged today counts among today's victories.
      logged_at: new Date().toISOString(),
      failed_at: null,
      fail_reason: null,
      is_manual_priority: false, // clears it off the top-3 list once done
    })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .or("status.neq.completed,failed_at.not.is.null")
    .select("*")
    .maybeSingle<Task>();

  if (error) throw new Error(`Failed to complete task: ${error.message}`);
  if (!data) return null;

  // Log an activity event for the friend feed, respecting the owning
  // goal/board's privacy (or the profile default for standalone tasks).
  await logTaskCompletedActivity(ownerId, { id: taskId, goal_id: data.goal_id, board_id: data.board_id ?? null });

  return data;
}

/** Records quest progress and XP already paid out (needs migration 0014). */
export async function setTaskPayout(
  taskId: string,
  ownerId: string,
  input: { progress?: number; xpAwarded?: number }
): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db
    .from("tasks")
    .update({
      ...(input.progress !== undefined ? { progress: Math.max(0, Math.min(100, Math.round(input.progress))) } : {}),
      ...(input.xpAwarded !== undefined ? { xp_awarded: Math.max(0, Math.round(input.xpAwarded)) } : {}),
    })
    .eq("id", taskId)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to save quest progress: ${error.message}`);
}

/**
 * Reopen a done (or failed) quest. Only a quest that is done changes, in one step, so of two undos racing each
 * other only one reopens it (and takes its XP back): the other gets null. A quest that isn't there throws.
 */
export async function reopenTask(taskId: string, ownerId: string): Promise<Task | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .update({ status: "open", completed_at: null, failed_at: null, fail_reason: null })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .eq("status", "completed")
    .select("*")
    .maybeSingle<Task>();

  if (error) throw new Error(`Failed to reopen task: ${error.message}`);
  if (data) return data;
  const { data: still } = await db.from("tasks").select("id").eq("id", taskId).eq("owner_id", ownerId).maybeSingle();
  if (!still) throw new Error("That quest isn't here anymore.");
  return null;
}

/** Mark a quest failed: it leaves the open lists like a finished one, pays nothing, and can be reopened. */
export async function failTask(taskId: string, ownerId: string, reason?: string | null): Promise<Task> {
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin()
    .from("tasks")
    .update({ status: "completed", completed_at: now, logged_at: now, failed_at: now, fail_reason: reason?.trim().slice(0, 300) || null, is_manual_priority: false })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .eq("status", "open")
    .select("*")
    .maybeSingle();
  if (error) throw new Error(`Couldn't mark that quest failed: ${error.message}`);
  if (data) return data;
  // Already finished (failed a moment ago from another card or tap, or done): nothing to change, no error
  // (owner, Nov 18: a second tap on "Quest failure" showed React error #441).
  const { data: cur, error: e2 } = await supabaseAdmin().from("tasks").select("*").eq("id", taskId).eq("owner_id", ownerId).maybeSingle();
  if (e2 || !cur) throw new Error("That quest isn't there any more.");
  return cur;
}

/**
 * Reschedule a task's calendar slot, incrementing its reschedule_count
 * (drives the redness-gradient UI). Priority #4 wires this up to real
 * Google Calendar slot suggestions; for now this just records the change.
 */
export async function rescheduleTask(
  taskId: string,
  ownerId: string,
  scheduledStart: string,
  scheduledEnd: string,
  googleCalendarEventId?: string,
  /** False while planning a day: moving a quest around a plan isn't a reschedule. */
  countAsReschedule = true
): Promise<Task> {
  const db = supabaseAdmin();
  const { data: current, error: fetchError } = await db
    .from("tasks")
    .select("reschedule_count, is_on_calendar")
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .single();

  if (fetchError) throw new Error(`Failed to load task: ${fetchError.message}`);

  const nextCount = current.is_on_calendar && countAsReschedule
    ? current.reschedule_count + 1
    : current.reschedule_count;

  const { data, error } = await db
    .from("tasks")
    .update({
      scheduled_start: scheduledStart,
      scheduled_end: scheduledEnd,
      is_on_calendar: true,
      reschedule_count: nextCount,
      ...(googleCalendarEventId ? { google_calendar_event_id: googleCalendarEventId } : {}),
    })
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to reschedule task: ${error.message}`);
  return data;
}

/** Take a quest back off the calendar; returns its Google event id, if it had one. */
export async function unscheduleTask(taskId: string, ownerId: string): Promise<string | null> {
  const db = supabaseAdmin();
  const { data: current } = await db.from("tasks").select("google_calendar_event_id").eq("id", taskId).eq("owner_id", ownerId).maybeSingle();
  const { error } = await db
    .from("tasks")
    .update({ is_on_calendar: false, scheduled_start: null, scheduled_end: null, google_calendar_event_id: null })
    .eq("id", taskId)
    .eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to take it off the calendar: ${error.message}`);
  return (current?.google_calendar_event_id as string | null) ?? null;
}

export async function getTask(taskId: string, ownerId: string): Promise<Task | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load task: ${error.message}`);
  return data;
}

/**
 * Open, calendar-scheduled tasks starting within the next `windowMinutes`
 * that haven't gotten a reminder yet — feeds the reschedule-reminder cron
 * route (Priority #9).
 */
export async function listUpcomingTasksNeedingReminder(windowMinutes: number): Promise<Task[]> {
  const db = supabaseAdmin();
  const now = new Date();
  const windowEnd = new Date(now.getTime() + windowMinutes * 60_000);

  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("status", "open")
    .eq("is_on_calendar", true)
    .is("reminder_sent_at", null)
    .gte("scheduled_start", now.toISOString())
    .lte("scheduled_start", windowEnd.toISOString());

  if (error) throw new Error(`Failed to list tasks needing reminders: ${error.message}`);
  return data ?? [];
}

/**
 * Tasks to show on the Calendar view for a given date range: anything
 * scheduled onto the calendar whose [scheduled_start, scheduled_end) window
 * overlaps the range, plus anything completed within the range (even if it
 * was never pulled onto the calendar) — per spec, completed tasks show
 * inline "at their scheduled (or completed) time". De-duped by id since a
 * task can satisfy both conditions.
 */
export async function listCalendarTasksForOwner(
  ownerId: string,
  rangeStart: Date,
  rangeEnd: Date
): Promise<Task[]> {
  const db = supabaseAdmin();
  const startIso = rangeStart.toISOString();
  const endIso = rangeEnd.toISOString();

  // A quest's further sessions load beside the quests, not after them (faster and lighter part E: one wait less).
  const sessionsP = listTaskSessionsAsTasks(ownerId, rangeStart, rangeEnd).catch(() => [] as Task[]);
  const [scheduledRes, completedRes, miniRes] = await Promise.all([
    db
      .from("tasks")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("is_on_calendar", true)
      .lt("scheduled_start", endIso)
      .gt("scheduled_end", startIso),
    db
      .from("tasks")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("status", "completed")
      .gte("completed_at", startIso)
      .lt("completed_at", endIso),
    // Mini-quests with a time ("take out the trash, 4:30") sit on the calendar at that time for their length,
    // without being put on Google Calendar (owner, Nov 3). Kept local; the view drops end-of-day deadlines.
    db
      .from("tasks")
      .select("*")
      .eq("owner_id", ownerId)
      .eq("status", "open")
      .eq("is_tiny", true)
      .gte("due_at", startIso)
      .lt("due_at", endIso),
  ]);

  if (scheduledRes.error) throw new Error(`Failed to list scheduled tasks: ${scheduledRes.error.message}`);
  if (completedRes.error) throw new Error(`Failed to list completed tasks: ${completedRes.error.message}`);

  const byId = new Map<string, Task>();
  for (const t of scheduledRes.data ?? []) byId.set(t.id, t);
  for (const t of completedRes.data ?? []) byId.set(t.id, t);
  for (const t of miniRes.data ?? []) if (!byId.has(t.id) && !t.locked_by_task_id) byId.set(t.id, t);
  // A quest's further sessions (it ran long; more of it tomorrow morning): a copy of the quest per session.
  const sessions = await sessionsP;
  return [...byId.values(), ...sessions];
}

export type TaskSession = { id: string; task_id: string; starts_at: string; ends_at: string; google_calendar_event_id: string | null };

/** Each further session in the range as a copy of its quest, at the session's time. */
export async function listTaskSessionsAsTasks(ownerId: string, rangeStart: Date, rangeEnd: Date): Promise<Task[]> {
  const db = supabaseAdmin();
  // The quest comes along in the same request (embedded through task_id), not in a second one after it.
  const { data, error } = await db
    .from("task_sessions")
    .select("id, task_id, starts_at, ends_at, google_calendar_event_id, task:tasks(*)")
    .eq("owner_id", ownerId)
    .eq("task.owner_id", ownerId)
    .lt("starts_at", rangeEnd.toISOString())
    .gt("ends_at", rangeStart.toISOString());
  if (error || !data?.length) return [];
  const rows = data as unknown as (TaskSession & { task: Task | null })[];
  const out: Task[] = [];
  for (const r of rows) {
    const t = r.task;
    if (!t) continue;
    out.push({ ...t, session_id: r.id, is_on_calendar: true, scheduled_start: r.starts_at, scheduled_end: r.ends_at, google_calendar_event_id: r.google_calendar_event_id });
  }
  return out;
}

export async function getTaskSession(sessionId: string, ownerId: string): Promise<TaskSession | null> {
  const { data } = await supabaseAdmin().from("task_sessions").select("id, task_id, starts_at, ends_at, google_calendar_event_id").eq("id", sessionId).eq("owner_id", ownerId).maybeSingle();
  return (data as TaskSession | null) ?? null;
}

export async function addTaskSession(ownerId: string, taskId: string, startISO: string, endISO: string, googleEventId: string | null): Promise<TaskSession> {
  const { data, error } = await supabaseAdmin()
    .from("task_sessions")
    .insert({ owner_id: ownerId, task_id: taskId, starts_at: startISO, ends_at: endISO, google_calendar_event_id: googleEventId })
    .select("id, task_id, starts_at, ends_at, google_calendar_event_id")
    .single();
  if (error) throw new Error(`Couldn't add the session: ${error.message}`);
  return data as TaskSession;
}

export async function updateTaskSession(sessionId: string, ownerId: string, patch: { starts_at?: string; ends_at?: string; google_calendar_event_id?: string | null }): Promise<void> {
  const { error } = await supabaseAdmin().from("task_sessions").update(patch).eq("id", sessionId).eq("owner_id", ownerId);
  if (error) throw new Error(`Couldn't move the session: ${error.message}`);
}

export async function deleteTaskSession(sessionId: string, ownerId: string): Promise<void> {
  const { error } = await supabaseAdmin().from("task_sessions").delete().eq("id", sessionId).eq("owner_id", ownerId);
  if (error) throw new Error(`Couldn't take the session off: ${error.message}`);
}

export async function markReminderSent(taskId: string): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db
    .from("tasks")
    .update({ reminder_sent_at: new Date().toISOString() })
    .eq("id", taskId);
  if (error) throw new Error(`Failed to mark reminder sent: ${error.message}`);
}

export async function setTaskGrantsReward(taskId: string, ownerId: string, grantsReward: boolean): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("tasks").update({ grants_reward: grantsReward }).eq("id", taskId).eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to update quest: ${error.message}`);
}

/** The open quest that is this reward itself, if the reward was accepted with one. */
export async function findOpenRewardTask(rewardId: string, ownerId: string): Promise<Task | null> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("owner_id", ownerId)
    .eq("reward_id", rewardId)
    .eq("status", "open")
    .limit(1);
  if (error) return null;
  return (data?.[0] as Task) ?? null;
}

/** Remove a reward's still-open quests (and its open prerequisite) when it's put back. */
export async function deleteOpenRewardTasks(rewardId: string, ownerId: string): Promise<void> {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("tasks")
    .select("id, locked_by_task_id")
    .eq("owner_id", ownerId)
    .eq("reward_id", rewardId)
    .eq("status", "open");
  if (error || !data?.length) return;
  const ids = new Set<string>();
  for (const t of data as { id: string; locked_by_task_id: string | null }[]) {
    ids.add(t.id);
    if (t.locked_by_task_id) ids.add(t.locked_by_task_id);
  }
  await db.from("tasks").delete().eq("owner_id", ownerId).eq("status", "open").in("id", Array.from(ids));
}

export async function setPowerUp(taskId: string, ownerId: string, isPowerUp: boolean): Promise<void> {
  const db = supabaseAdmin();
  const { error } = await db.from("tasks").update({ is_power_up: isPowerUp }).eq("id", taskId).eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to update power-up: ${error.message}`);
}

/** Power-ups: any quest that takes 15 minutes or less — open ones, plus ones finished since `sinceISO`. */
export const POWER_UP_MAX_MINUTES = 15;
export async function listPowerUps(ownerId: string, sinceISO: string): Promise<{ open: Task[]; done: Task[] }> {
  const db = supabaseAdmin();
  const quick = () =>
    db.from("tasks").select("*").eq("owner_id", ownerId).not("estimate_minutes", "is", null).lte("estimate_minutes", POWER_UP_MAX_MINUTES);
  const [open, done] = await Promise.all([
    quick().eq("status", "open").eq("is_aspiration", false).order("estimate_minutes").order("created_at"),
    quick().eq("status", "completed").gte("completed_at", sinceISO).order("completed_at", { ascending: false }),
  ]);
  if (open.error) return { open: [], done: [] };
  return { open: (open.data ?? []) as Task[], done: (done.data ?? []) as Task[] };
}

export async function countOpenPowerUps(ownerId: string): Promise<number> {
  const db = supabaseAdmin();
  const { count, error } = await db
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .not("estimate_minutes", "is", null)
    .lte("estimate_minutes", POWER_UP_MAX_MINUTES)
    .eq("status", "open")
    .eq("is_aspiration", false);
  return error ? 0 : (count ?? 0);
}

/** File a quest on another board (null = no board). */
export async function setTaskBoard(taskId: string, ownerId: string, boardId: string | null): Promise<void> {
  const { error } = await supabaseAdmin().from("tasks").update({ board_id: boardId }).eq("id", taskId).eq("owner_id", ownerId);
  if (error) throw new Error(`Failed to move the quest: ${error.message}`);
}

/** Whether a quest is listed in Additional Quests (false = only on its board). */
export async function setTaskInAdditional(taskId: string, ownerId: string, value: boolean): Promise<void> {
  const { error } = await supabaseAdmin().from("tasks").update({ in_additional: value }).eq("id", taskId).eq("owner_id", ownerId);
  if (error && /in_additional/.test(error.message)) throw new Error("Taking quests off the Today screen needs a quick database update first.");
  if (error) throw new Error(`Failed to update the quest: ${error.message}`);
}

/**
 * The open quests waiting behind each of these quests (its sequence), by quest id: on the calendar they
 * read as the visit's agenda (owner, Nov 3: once time with Dad is on the calendar, the quests behind it are agenda options).
 */
/**
 * Every open quest that waits behind another, by the quest it waits behind. Needs no ids, so a page can ask for it
 * beside its other loaders instead of after them (faster and lighter part E); `pickWaitingBehind` keeps the ones it shows.
 */
export async function listAllWaitingBehind(ownerId: string): Promise<Record<string, { id: string; title: string }[]>> {
  const { data, error } = await supabaseAdmin()
    .from("tasks")
    .select("id, title, locked_by_task_id, sort_order")
    .eq("owner_id", ownerId)
    .neq("status", "completed")
    .not("locked_by_task_id", "is", null)
    .limit(1000);
  if (error || !data) return {};
  const out: Record<string, { id: string; title: string }[]> = {};
  for (const t of (data as { id: string; title: string; locked_by_task_id: string; sort_order: number | null }[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))) {
    (out[t.locked_by_task_id] ??= []).push({ id: t.id, title: t.title });
  }
  return out;
}

/** The part of `listAllWaitingBehind` for these quests (open ones only, as `listWaitingBehind` gives). */
export function pickWaitingBehind(all: Record<string, { id: string; title: string }[]>, list: Task[]): Record<string, { id: string; title: string }[]> {
  const out: Record<string, { id: string; title: string }[]> = {};
  for (const t of list) if (t.status !== "completed" && all[t.id]) out[t.id] = all[t.id];
  return out;
}

export async function listWaitingBehind(ownerId: string, ids: string[]): Promise<Record<string, { id: string; title: string }[]>> {
  if (!ids.length) return {};
  const { data, error } = await supabaseAdmin()
    .from("tasks")
    .select("id, title, locked_by_task_id, sort_order")
    .eq("owner_id", ownerId)
    .neq("status", "completed")
    .in("locked_by_task_id", ids.slice(0, 200));
  if (error || !data) return {};
  const out: Record<string, { id: string; title: string }[]> = {};
  for (const t of (data as { id: string; title: string; locked_by_task_id: string; sort_order: number | null }[]).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))) {
    (out[t.locked_by_task_id] ??= []).push({ id: t.id, title: t.title });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Per-quest extras (split plan D3): a place, a calendar card look and a progress count live on the quest's
// own columns (`tasks.place`, `card_look`, `progress_unit`, migrations D1 and 0099).
// Every write checks the quest is the owner's.
// ---------------------------------------------------------------------------
export type QuestExtrasRow = { id: string; place: string | null; card_look: unknown; progress_unit: unknown };

/** Every quest of this owner that has a place, a card look or a progress count. */
export async function listQuestExtras(ownerId: string): Promise<QuestExtrasRow[]> {
  const { data, error } = await supabaseAdmin()
    .from("tasks")
    .select("id, place, card_look, progress_unit")
    .eq("owner_id", ownerId)
    .or("place.not.is.null,card_look.not.is.null,progress_unit.not.is.null");
  if (error) throw new Error(`Couldn't read quest extras: ${error.message}`);
  return (data ?? []) as QuestExtrasRow[];
}

async function setQuestColumn(ownerId: string, taskId: string, column: "place" | "card_look" | "progress_unit", value: unknown) {
  const { data, error } = await supabaseAdmin().from("tasks").update({ [column]: value ?? null }).eq("id", taskId).eq("owner_id", ownerId).select("id");
  if (error) throw new Error(`Couldn't save: ${error.message}`);
  if (!data?.length) throw new Error("Unknown quest.");
}
export const setQuestPlace = (ownerId: string, taskId: string, place: string | null) => setQuestColumn(ownerId, taskId, "place", place);
export const setQuestCardLook = (ownerId: string, taskId: string, look: unknown) => setQuestColumn(ownerId, taskId, "card_look", look);
export const setQuestProgressUnit = (ownerId: string, taskId: string, unit: unknown) => setQuestColumn(ownerId, taskId, "progress_unit", unit);
