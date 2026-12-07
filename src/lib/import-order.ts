/**
 * "Put at bottom of list" on an import card (owner, Dec 6, Rocks 7): its `sort` jumps past this, so it goes
 * last in its column, the To sort strip (which is otherwise newest first) and the one-by-one line.
 */
export const BOTTOM_SORT = 1_000_000;

export const atBottom = (c: { sort: number }) => c.sort >= BOTTOM_SORT;
