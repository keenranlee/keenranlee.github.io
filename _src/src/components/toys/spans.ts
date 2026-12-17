import type { ShelfSpan } from './layout';

/**
 * Two-row shelf footprints shared by the public drawer, its packer and the
 * studio editor. Games are full-height squares (4×2 columns → square).
 */
const MOBILE: ShelfSpan = { w: 2, h: 2 };

export const TOY_SPANS: Record<string, { desktop: ShelfSpan; mobile: ShelfSpan }> = {
  minesweeper: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  music: { desktop: { w: 3, h: 1 }, mobile: MOBILE },
  flappy: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  game2048: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  piano: { desktop: { w: 3, h: 1 }, mobile: MOBILE },
  fireworks: { desktop: { w: 3, h: 2 }, mobile: MOBILE },
  beatpad: { desktop: { w: 3, h: 1 }, mobile: MOBILE },
  guestbook: { desktop: { w: 3, h: 1 }, mobile: MOBILE },
  watermelon: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  planewar: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  jump: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  aim: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
  tetris: { desktop: { w: 4, h: 2 }, mobile: MOBILE },
};

export const TOY_DESKTOP_SPANS: Record<string, ShelfSpan> = Object.fromEntries(
  Object.entries(TOY_SPANS).map(([id, span]) => [id, span.desktop]),
);
