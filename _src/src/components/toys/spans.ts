import type { ShelfSpan } from './layout';

/** Bento footprints shared by the public shelf, its packer and the studio editor. */
export const TOY_SPANS: Record<string, { desktop: ShelfSpan; mobile: ShelfSpan }> = {
  minesweeper: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  music: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  flappy: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  game2048: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  piano: { desktop: { w: 4, h: 2 }, mobile: { w: 3, h: 2 } },
  fireworks: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  beatpad: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  guestbook: { desktop: { w: 4, h: 3 }, mobile: { w: 3, h: 3 } },
  watermelon: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  planewar: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
  jump: { desktop: { w: 4, h: 4 }, mobile: { w: 3, h: 4 } },
};

export const TOY_DESKTOP_SPANS: Record<string, ShelfSpan> = Object.fromEntries(
  Object.entries(TOY_SPANS).map(([id, span]) => [id, span.desktop]),
);
