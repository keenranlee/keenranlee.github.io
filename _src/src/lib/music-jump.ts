const HINT_SHOWN_KEY = 'keenran-music-hint-shown-v2';
const TAB_STATE_KEY = '__keenranMusicJump';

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

interface MusicTabState {
  jump?: SavedMusicJump | null;
  restore?: MusicJumpOrigin | null;
  hintPending?: boolean;
  hintShown?: boolean;
}

// window.name survives same-tab cross-origin navigation (blog.keenran.top ->
// studio.keenran.top), which sessionStorage/localStorage cannot do. It is also
// available after a reload in the same tab, so jump + restore state lives here.
function readTabState(): MusicTabState {
  try {
    if (!window.name) return {};
    const root = JSON.parse(window.name) as unknown;
    if (!root || typeof root !== 'object' || Array.isArray(root)) return {};
    const state = (root as Record<string, unknown>)[TAB_STATE_KEY];
    if (!state || typeof state !== 'object' || Array.isArray(state)) return {};
    return state as MusicTabState;
  } catch {
    return {};
  }
}

function writeTabState(patch: Partial<MusicTabState>) {
  try {
    let root: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(window.name || '{}') as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        root = parsed as Record<string, unknown>;
      }
    } catch {
      root = {};
    }
    const current = readTabState();
    const next: MusicTabState = { ...current, ...patch };
    if (next.jump === null) delete next.jump;
    if (next.restore === null) delete next.restore;
    if (!next.jump && !next.restore && !next.hintPending && !next.hintShown) {
      delete root[TAB_STATE_KEY];
    } else {
      root[TAB_STATE_KEY] = next;
    }
    window.name = Object.keys(root).length ? JSON.stringify(root) : '';
  } catch {
    // ignore
  }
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
    const parsed = readTabState().jump;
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
  writeTabState({ jump });
}

export function clearSavedJump() {
  writeTabState({ jump: null });
}

export function writeRestoreOrigin(origin: MusicJumpOrigin) {
  writeTabState({ restore: origin });
}

export function takeRestoreOrigin(): MusicJumpOrigin | null {
  const state = readTabState();
  if (!state.restore || typeof state.restore.url !== 'string') return null;
  const origin = normalizeOrigin(state.restore);
  writeTabState({ restore: null });
  return origin;
}

// ---------------------------------------------------------------------------
// Cute first-time hint bookkeeping (per tab, mirrored into localStorage on the
// current origin so a normal reload does not repeat it)
// ---------------------------------------------------------------------------
export function requestJumpHintIfFirst() {
  try {
    const state = readTabState();
    const shownLocally = localStorage.getItem(HINT_SHOWN_KEY) === '1';
    if (!state.hintShown && !shownLocally) writeTabState({ hintPending: true });
  } catch {
    // ignore
  }
}

export function takeJumpHintPending() {
  try {
    const state = readTabState();
    if (!state.hintPending) return false;
    writeTabState({ hintPending: false, hintShown: true });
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
