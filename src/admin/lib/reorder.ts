type Ordered = { id: string; sort_order: number; created_at: string };

function compare(a: Ordered, b: Ordered): number {
  return (
    a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
  );
}

/** Rows in list order: by `sort_order`, then `created_at` (as the database). */
export function sortRows<T extends Ordered>(rows: T[]): T[] {
  return [...rows].sort(compare);
}

/** One row's new `sort_order`, with the value it had (to put it back on failure). */
export type OrderChange = { id: string; sort_order: number; was: number };

/** Gap left between rows when a list is renumbered, so there is room to move. */
const STEP = 10;

/**
 * The changes that move `item` one place among `rows`, the list the owner
 * sees, in list order (as `sortRows` leaves them). Without ties the item and
 * its neighbour swap `sort_order`. When rows share a `sort_order` (for example
 * all 0) a swap would change nothing, so the list is first renumbered
 * 10, 20, 30... in its current order and then the move is made. Only rows whose
 * value changes are listed; an empty list means there is nowhere to move.
 *
 * When `rows` is a filtered view (one category of photos), pass the whole list
 * as `all`: ties are looked for and renumbering is done across `all`, so rows
 * outside the view keep their place relative to each other and to the rest,
 * which matters where the site reads the global order (the home page's photos).
 */
export function planMove<T extends { id: string; sort_order: number }>(
  rows: T[],
  item: T,
  direction: "up" | "down",
  all: T[] = rows,
): OrderChange[] {
  const at = rows.findIndex((r) => r.id === item.id);
  const neighbour = rows[direction === "up" ? at - 1 : at + 1];
  if (at === -1 || !neighbour) return [];
  const from = all.findIndex((r) => r.id === item.id);
  const to = all.findIndex((r) => r.id === neighbour.id);
  if (from === -1 || to === -1) return [];

  const tied = new Set(all.map((r) => r.sort_order)).size < all.length;
  const values = all.map((r, i) => (tied ? (i + 1) * STEP : r.sort_order));
  [values[from], values[to]] = [values[to], values[from]];

  const changes: OrderChange[] = [];
  all.forEach((r, i) => {
    if (values[i] !== r.sort_order) {
      changes.push({ id: r.id, sort_order: values[i], was: r.sort_order });
    }
  });
  return changes;
}

/** The rows with the changes applied, in list order. */
export function applyOrder<T extends Ordered>(
  rows: T[],
  changes: OrderChange[],
): T[] {
  const byId = new Map(changes.map((c) => [c.id, c.sort_order]));
  return sortRows(
    rows.map((r) => {
      const next = byId.get(r.id);
      return next === undefined ? r : { ...r, sort_order: next };
    }),
  );
}
