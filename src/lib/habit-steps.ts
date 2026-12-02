/** A sub-habit as the completion rule sees it: `optional` ones don't count toward finishing the habit (owner, Nov 14). */
export type StepLike = { id: string; optional?: boolean };

/**
 * Whether these ticks finish the habit: true once every required sub-habit is ticked,
 * false while one isn't, and null when none is required (ticking never finishes it on its own).
 * With `anyOne` (the habit's "Done after any one" switch, owner Nov 28), one tick of any sub-habit finishes it
 * and no ticks undo it.
 */
export function stepsComplete(steps: StepLike[], isTicked: (id: string) => boolean, anyOne?: boolean | null): boolean | null {
  if (anyOne && steps.length) return steps.some((st) => isTicked(st.id));
  const required = steps.filter((st) => !st.optional);
  if (!required.length) return null;
  return required.every((st) => isTicked(st.id));
}
