import type { ShelfSpan } from './layout';

/** Bento footprints shared by the public shelf, its packer and the studio editor. */
export const TOY_SPANS: Record<string, { desktop: ShelfSpan; mobile: ShelfSpan }> = {
  minesweeper: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  music: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  flappy: { desktop: { w: 3, h: 3 }, mobile: { w: 2, h: 3 } },
  game2048: { desktop: { w: 3, h: 3 }, mobile: { w: 2, h: 3 } },
  piano: { desktop: { w: 4, h: 2 }, mobile: { w: 3, h: 2 } },
  fireworks: { desktop: { w: 5, h: 3 }, mobile: { w: 3, h: 3 } },
  beatpad: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  guestbook: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  watermelon: { desktop: { w: 3, h: 3 }, mobile: { w: 2, h: 3 } },
  planewar: { desktop: { w: 3, h: 3 }, mobile: { w: 2, h: 3 } },
  jump: { desktop: { w: 3, h: 3 }, mobile: { w: 2, h: 3 } },
};

export const TOY_DESKTOP_SPANS: Record<string, ShelfSpan> = Object.fromEntries(
  Object.entries(TOY_SPANS).map(([id, span]) => [id, span.desktop]),
);
