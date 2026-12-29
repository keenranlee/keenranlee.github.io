const JUMP_KEY = 'keenran-music-jump-v1';
const RESTORE_KEY = 'keenran-music-restore-v1';
const HINT_PENDING_KEY = 'keenran-music-hint-pending-v1';
const HINT_SHOWN_KEY = 'keenran-music-hint-shown-v2';

export interface MusicJumpOrigin {
  url: string;
  scrollX: number;
  scrollY: number;
  drawerLeft: number | null;
}

export interface SavedMusicJump {
  origin: MusicJumpOrigin;
  target: string;
  entered: boolean;
}

// ---------------------------------------------------------------------------
// Shared playback state (used by ToyMusic -> top-left music button)
// ---------------------------------------------------------------------------
let playingOwner: symbol | null = null;
const playbackListeners = new Set<() => void>();

export function subscribeMusicPlayback(listener: () => void) {
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}

export function getMusicPlaybackSnapshot() {
  return playingOwner !== null;
}

export function setMusicPlayback(owner: symbol, playing: boolean) {
  const previous = playingOwner;
  if (playing) playingOwner = owner;
  else if (playingOwner === owner) playingOwner = null;
  if (previous !== playingOwner) {
    for (const listener of playbackListeners) listener();
  }
}

// ---------------------------------------------------------------------------
// Session storage helpers
// ---------------------------------------------------------------------------
export function readSavedJump(): SavedMusicJump | null {
  try {
    const raw = sessionStorage.getItem(JUMP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedMusicJump>;
    if (!parsed?.origin || typeof parsed.origin.url !== 'string' || typeof parsed.target !== 'string') return null;
    return {
      origin: normalizeOrigin(parsed.origin),
      target: parsed.target,
      entered: Boolean(parsed.entered),
    };
  } catch {
    return null;
  }
}

function normalizeOrigin(value: Partial<MusicJumpOrigin>): MusicJumpOrigin {
  return {
    url: String(value.url || '/'),
    scrollX: Number.isFinite(Number(value.scrollX)) ? Number(value.scrollX) : 0,
    scrollY: Number.isFinite(Number(value.scrollY)) ? Math.max(0, Number(value.scrollY)) : 0,
    drawerLeft: value.drawerLeft === null || value.drawerLeft === undefined ? null : Number.isFinite(Number(value.drawerLeft)) ? Number(value.drawerLeft) : null,
  };
}

export function writeSavedJump(jump: SavedMusicJump) {
  try {
    sessionStorage.setItem(JUMP_KEY, JSON.stringify(jump));
  } catch {
    // ignore
  }
}

export function clearSavedJump() {
  try {
    sessionStorage.removeItem(JUMP_KEY);
  } catch {
    // ignore
  }
}

export function writeRestoreOrigin(origin: MusicJumpOrigin) {
  try {
    sessionStorage.setItem(RESTORE_KEY, JSON.stringify({ origin }));
  } catch {
    // ignore
  }
}

export function takeRestoreOrigin(): MusicJumpOrigin | null {
  try {
    const raw = sessionStorage.getItem(RESTORE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(RESTORE_KEY);
    const parsed = JSON.parse(raw) as { origin?: Partial<MusicJumpOrigin> };
    return parsed?.origin && typeof parsed.origin.url === 'string' ? normalizeOrigin(parsed.origin) : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Cute first-time hint bookkeeping
// ---------------------------------------------------------------------------
export function requestJumpHintIfFirst() {
  try {
    if (!localStorage.getItem(HINT_SHOWN_KEY)) sessionStorage.setItem(HINT_PENDING_KEY, '1');
  } catch {
    // ignore
  }
}

export function takeJumpHintPending() {
  try {
    const pending = sessionStorage.getItem(HINT_PENDING_KEY) === '1';
    if (!pending) return false;
    sessionStorage.removeItem(HINT_PENDING_KEY);
    localStorage.setItem(HINT_SHOWN_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// DOM scrolling helpers
// ---------------------------------------------------------------------------
export function samePageUrl(a: string, b: string) {
  try {
    const ua = new URL(a, window.location.href);
    const ub = new URL(b, window.location.href);
    return ua.origin === ub.origin && ua.pathname === ub.pathname && ua.search === ub.search;
  } catch {
    return false;
  }
}

function getDrawer() {
  return document.querySelector<HTMLElement>('.toy-drawer');
}

export function captureDrawerScrollLeft(): number | null {
  const drawer = getDrawer();
  return drawer ? drawer.scrollLeft : null;
}

function findMusicCard(): HTMLElement | null {
  const sets = Array.from(document.querySelectorAll<HTMLElement>('.toy-drawer__set'));
  const middle = sets[1] || sets[0];
  const preferred = middle?.querySelector<HTMLElement>('[data-toy="music"]');
  if (preferred) return preferred;
  const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-toy="music"]'));
  const visible = cards.find((card) => {
    const rect = card.getBoundingClientRect();
    return rect.width > 0 && rect.right > 0 && rect.left < window.innerWidth;
  });
  return visible || cards[0] || null;
}

export function hasMusicCard() {
  return Boolean(document.querySelector('[data-toy="music"]'));
}

function scrollWindowToY(y: number, smooth: boolean) {
  const target = Math.max(0, y);
  const lenis = (window as unknown as {
    __lenis?: { scrollTo: (target: number, options?: { immediate?: boolean; duration?: number }) => void };
  }).__lenis;
  if (lenis && typeof lenis.scrollTo === 'function') {
    lenis.scrollTo(target, { immediate: !smooth, duration: smooth ? 1.05 : 0 });
    return;
  }
  window.scrollTo({ top: target, left: window.scrollX, behavior: smooth ? 'smooth' : 'auto' });
}

export function enterMusicView(options: { smooth: boolean }) {
  const card = findMusicCard();
  const drawer = getDrawer();
  if (!card || !drawer) return false;

  const drawerRect = drawer.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const cardCenterInContent = cardRect.left - drawerRect.left + drawer.scrollLeft + cardRect.width / 2;
  const targetLeft = Math.max(0, cardCenterInContent - drawer.clientWidth / 2);
  if (Math.abs(drawer.scrollLeft - targetLeft) > 4) {
    if (options.smooth) drawer.scrollTo({ left: targetLeft, behavior: 'smooth' });
    else drawer.scrollLeft = targetLeft;
  }

  const cardHeight = cardRect.height || 360;
  const headerOffset = window.innerWidth <= 760 ? 80 : 96;
  const centeredTop =
    cardRect.top + window.scrollY - Math.max(headerOffset, (window.innerHeight - cardHeight) / 2);
  const maxTop = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const targetTop = Math.min(maxTop, Math.max(0, centeredTop));
  if (Math.abs(window.scrollY - targetTop) > 6) scrollWindowToY(targetTop, options.smooth);
  return true;
}

export function waitForMusicCardAndEnter(options: { smooth: boolean; maxTries?: number; onDone?: (entered: boolean) => void }) {
  const maxTries = options.maxTries ?? 80;
  let tries = 0;
  const tick = () => {
    if (enterMusicView({ smooth: options.smooth })) {
      options.onDone?.(true);
      return;
    }
    tries += 1;
    if (tries < maxTries) {
      window.setTimeout(tick, 150);
    } else {
      options.onDone?.(false);
    }
  };
  tick();
}

export function restoreOriginInPlace(origin: MusicJumpOrigin) {
  const drawer = getDrawer();
  if (drawer && origin.drawerLeft !== null) drawer.scrollLeft = origin.drawerLeft;
  window.scrollTo({ top: origin.scrollY, left: origin.scrollX, behavior: 'auto' });
  scrollWindowToY(origin.scrollY, false);
}

export function restoreOriginWithRetry(origin: MusicJumpOrigin, maxTries = 80) {
  let tries = 0;
  const tick = () => {
    const drawer = getDrawer();
    if (drawer && origin.drawerLeft !== null && Math.abs(drawer.scrollLeft - origin.drawerLeft) > 2) {
      drawer.scrollLeft = origin.drawerLeft;
    }
    scrollWindowToY(origin.scrollY, false);
    const yOk = Math.abs(window.scrollY - origin.scrollY) <= 3;
    const drawerOk =
      origin.drawerLeft === null
        ? true
        : Boolean(drawer) && Math.abs((drawer as HTMLElement).scrollLeft - origin.drawerLeft) <= 3;
    tries += 1;
    if ((!yOk || !drawerOk) && tries < maxTries) {
      window.setTimeout(tick, 120);
    }
  };
  window.requestAnimationFrame(tick);
}
