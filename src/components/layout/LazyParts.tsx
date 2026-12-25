"use client";

import dynamic from "next/dynamic";
import { warmWhenIdle } from "@/lib/warm-when-idle";

/**
 * Parts that only a tap opens (the + sheet, popups, menus, celebrations): each loads in its own
 * file instead of with every screen's first JavaScript, and is fetched quietly once the page has
 * settled, so the first tap still opens at once (faster-and-lighter part C, Dec 25).
 * Import these instead of the originals wherever the part is drawn only after a tap.
 */
export const CreateSheet = dynamic(() => import("@/components/create/CreateSheet").then((m) => m.CreateSheet), { ssr: false });
warmWhenIdle(() => import("@/components/create/CreateSheet"));

export const QuestComplete = dynamic(() => import("@/components/celebration/QuestComplete").then((m) => m.QuestComplete), { ssr: false });
warmWhenIdle(() => import("@/components/celebration/QuestComplete"));

export const ProgressCelebration = dynamic(() => import("@/components/celebration/ProgressCelebration").then((m) => m.ProgressCelebration), { ssr: false });
export const RewardCelebration = dynamic(() => import("@/components/celebration/RewardCelebration").then((m) => m.RewardCelebration), { ssr: false });

export const QuestActionMenu = dynamic(() => import("@/components/tasks/QuestActionMenu").then((m) => m.QuestActionMenu), { ssr: false });
warmWhenIdle(() => import("@/components/tasks/QuestActionMenu"));

export const SnoozePicker = dynamic(() => import("@/components/tasks/SnoozePicker").then((m) => m.SnoozePicker), { ssr: false });
export const EarlyBonusPopup = dynamic(() => import("@/components/tasks/EarlyBonusFields").then((m) => m.EarlyBonusPopup), { ssr: false });

export const StepsTray = dynamic(() => import("@/components/tasks/StepsTray").then((m) => m.StepsTray), { ssr: false });
warmWhenIdle(() => import("@/components/tasks/StepsTray"));

export const PrioritizeTool = dynamic(() => import("@/components/tasks/PrioritizeTool").then((m) => m.PrioritizeTool), { ssr: false });
export const RiteEditorDialog = dynamic(() => import("@/components/evening/RiteEditorDialog").then((m) => m.RiteEditorDialog), { ssr: false });
export const IconPicker = dynamic(() => import("@/components/tasks/IconPicker").then((m) => m.IconPicker), { ssr: false });

export const EnergyCheck = dynamic(() => import("@/components/xp/EnergyCheck").then((m) => m.EnergyCheck), { ssr: false });
warmWhenIdle(() => import("@/components/xp/EnergyCheck"));

export const FocusMode = dynamic(() => import("@/components/one-thing/OneThing").then((m) => m.FocusMode), { ssr: false });
export const SequenceDialog = dynamic(() => import("@/components/tasks/Sequence").then((m) => m.SequenceDialog), { ssr: false });
export const TaskScheduleControl = dynamic(() => import("@/components/tasks/TaskScheduleControl").then((m) => m.TaskScheduleControl), { ssr: false });

// Rarer taps warm last.
warmWhenIdle(() => import("@/components/one-thing/OneThing"));
warmWhenIdle(() => import("@/components/tasks/TaskScheduleControl"));
warmWhenIdle(() => import("@/components/tasks/SnoozePicker"));
warmWhenIdle(() => import("@/components/tasks/EarlyBonusFields"));
warmWhenIdle(() => import("@/components/celebration/ProgressCelebration"));
warmWhenIdle(() => import("@/components/celebration/RewardCelebration"));
warmWhenIdle(() => import("@/components/tasks/PrioritizeTool"));
warmWhenIdle(() => import("@/components/evening/RiteEditorDialog"));
warmWhenIdle(() => import("@/components/tasks/IconPicker"));
