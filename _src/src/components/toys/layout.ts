/** Shared bento packer for the public drawer and the studio shelf editor. */

export const SHELF_ROWS = 6;

export interface ShelfSpan {
  w: number;
  h: number;
}

export interface ShelfPlacement {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PackedShelf {
  placements: ShelfPlacement[];
  cols: number;
}

/**
 * Flow items in order into a fixed-row, infinite-column grid. Each item takes
 * the first free rectangle (left to right, top to bottom); if it does not fit
 * in the current column it simply flows on to a later column.
 */
export function packShelf(
  order: string[],
  visible: Record<string, boolean>,
  spans: Record<string, ShelfSpan>,
): PackedShelf {
  const occupied = new Set<number>();
  const placements: ShelfPlacement[] = [];
  const key = (x: number, y: number) => x * 128 + y;
  let cols = 0;

  const fits = (x: number, y: number, w: number, h: number) => {
    if (y + h > SHELF_ROWS) return false;
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        if (occupied.has(key(x + dx, y + dy))) return false;
      }
    }
    return true;
  };

  for (const id of order) {
    if (visible[id] === false) continue;
    const span = spans[id];
    if (!span) continue;
    const w = Math.max(1, Math.min(span.w, 12));
    const h = Math.max(1, Math.min(span.h, SHELF_ROWS));
    let spot: [number, number] | null = null;
    for (let x = 0; !spot && x < 120; x++) {
      for (let y = 0; y + h <= SHELF_ROWS; y++) {
        if (fits(x, y, w, h)) {
          spot = [x, y];
          break;
        }
      }
    }
    if (!spot) continue;
    const [x, y] = spot;
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) occupied.add(key(x + dx, y + dy));
    }
    placements.push({ id, x, y, w, h });
    cols = Math.max(cols, x + w);
  }

  // A card with no neighbour sharing its horizontal range floats centred in
  // the shelf instead of leaving an awkward empty strip underneath.
  for (const placement of placements) {
    const sharesRange = placements.some(
      (other) =>
        other.id !== placement.id &&
        other.x < placement.x + placement.w &&
        other.x + other.w > placement.x,
    );
    if (!sharesRange) {
      placement.y = Math.floor((SHELF_ROWS - placement.h) / 2);
    }
  }

  return { placements, cols };
}
