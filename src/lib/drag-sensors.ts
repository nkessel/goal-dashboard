import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

type Plain = { activationConstraint: { distance?: number; delay?: number; tolerance?: number } };
const kept = new Map<string, Plain>();

/** The same options object every time for the same numbers. dnd-kit rebuilds its sensors whenever a
 * `useSensor` options object is new, and with them every draggable's listeners, so every card in a list
 * redrew on each redraw of its list (ticking a habit redrew all of Today's quest cards). */
export function sensorOptions<T extends Plain>(o: T): T {
  const k = JSON.stringify(o);
  let v = kept.get(k);
  if (!v) kept.set(k, (v = o));
  return v as T;
}

/** Keyboard dragging for sortable lists, one object for the whole app (see `sensorOptions`). */
export const SORTABLE_KEYS = { coordinateGetter: sortableKeyboardCoordinates };
