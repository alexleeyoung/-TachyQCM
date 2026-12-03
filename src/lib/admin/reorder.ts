export type MoveDirection = "up" | "down";

export interface Ordered {
  id: string;
  sortOrder: number;
}

/**
 * New `sortOrder` values after moving `id` one place up or down in `list`
 * (already in display order). Usually the two swapped rows only; when the
 * order values aren't distinct and increasing (e.g. several 0), every row is
 * renumbered 0, 1, 2… first so the swap means something.
 * Returns [] when the move is impossible (first row up, last row down, unknown id).
 */
export function moveItem(list: readonly Ordered[], id: string, direction: MoveDirection): Ordered[] {
  const index = list.findIndex((item) => item.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= list.length) return [];

  const strictlyIncreasing = list.every((item, i) => i === 0 || item.sortOrder > list[i - 1].sortOrder);
  if (strictlyIncreasing) {
    return [
      { id: list[index].id, sortOrder: list[target].sortOrder },
      { id: list[target].id, sortOrder: list[index].sortOrder },
    ];
  }

  const ids = list.map((item) => item.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  return ids
    .map((itemId, i) => ({ id: itemId, sortOrder: i }))
    .filter((next) => list.find((item) => item.id === next.id)!.sortOrder !== next.sortOrder);
}

/** `list` with the updates applied, re-sorted (for the optimistic UI). */
export function applyOrder<T extends Ordered>(list: readonly T[], updates: readonly Ordered[]): T[] {
  const next = new Map(updates.map((u) => [u.id, u.sortOrder]));
  return list
    .map((item) => (next.has(item.id) ? { ...item, sortOrder: next.get(item.id)! } : item))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
