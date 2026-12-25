import { useEffect, useRef, useState } from 'react';
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { Crosshair, Pause, RotateCcw, Sparkles, Timer, Trophy } from 'lucide-react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './AimTrainer.css';

const STORAGE_ID = 'aim-trainer';
const ROUND_MS = 20000;
const LOW_TIME_MS = 5000;
const MIN_RADIUS_PX = 17;
const MAX_RADIUS_PX = 56;
/** Target radius in cqmin at the start / end of a round. */
const R_CQ_START = 7.8;
const R_CQ_END = 4.2;
const FX_MS = 560;
const HIT_POINTS = 1;
const BULLSEYE_POINTS = 3;
/** Pointer within this fraction of the target radius counts as a bullseye. */
const BULLSEYE_RATIO = 0.34;

type Phase = 'menu' | 'playing' | 'finished';
type RunStatus = 'playing' | 'finished';
type FxKind = 'hit' | 'bullseye' | 'miss';

interface Target {
  id: number;
  /** Centre as a fraction (0..1) of the playfield width / height. */
  x: number;
  y: number;
}

interface RunState {
  hits: number;
  shots: number;
  score: number;
  bullseyes: number;
  target: Target | null;
}

interface SavedAimTrainer {
  v: 1;
  status: RunStatus;
  elapsedMs: number;
  hits: number;
  shots: number;
  score: number;
  bullseyes: number;
  best: number;
  target: Target | null;
  newBest: boolean;
}

interface Fx {
  id: number;
  kind: FxKind;
  x: number;
  y: number;
  text: string;
}

interface InitialState {
  phase: Phase;
  run: RunState;
  best: number;
  elapsedMs: number;
  hasSaved: boolean;
  newBest: boolean;
  nextTargetId: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function radiusCq(progress: number) {
  return R_CQ_START + (R_CQ_END - R_CQ_START) * clamp(progress, 0, 1);
}

function toCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : null;
}

function parseSaved(raw: unknown): SavedAimTrainer | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;
  if (o.status !== 'playing' && o.status !== 'finished') return null;

  const hits = toCount(o.hits);
  const shots = toCount(o.shots);
  const best = toCount(o.best);
  if (hits == null || shots == null || best == null) return null;
  if (hits > shots) return null;
  const storedScore = toCount(o.score);
  const storedBullseyes = toCount(o.bullseyes);
  // Older saves only tracked hits (1 point each); migrate them transparently.
  const score = Math.max(hits, storedScore ?? hits);
  const bullseyes = Math.min(hits, storedBullseyes ?? 0);

  const elapsed = o.elapsedMs;
  if (typeof elapsed !== 'number' || !Number.isFinite(elapsed) || elapsed < 0) return null;

  let status: RunStatus = o.status;
  let elapsedMs = Math.min(ROUND_MS, elapsed);
  if (status === 'playing' && elapsedMs >= ROUND_MS) {
    status = 'finished';
    elapsedMs = ROUND_MS;
  }

  let target: Target | null = null;
  if (status === 'playing') {
    const rawTarget = o.target;
    if (!rawTarget || typeof rawTarget !== 'object') return null;
    const t = rawTarget as Record<string, unknown>;
    if (typeof t.x !== 'number' || !Number.isFinite(t.x) || t.x < 0 || t.x > 1) return null;
    if (typeof t.y !== 'number' || !Number.isFinite(t.y) || t.y < 0 || t.y > 1) return null;
    const id =
      typeof t.id === 'number' && Number.isInteger(t.id) && t.id >= 0 ? t.id : 0;
    target = { id, x: t.x, y: t.y };
  }

  return {
    v: 1,
    status,
    elapsedMs: Math.max(0, Math.round(elapsedMs)),
    hits,
    shots,
    score,
    bullseyes,
    best: Math.max(best, score),
    target,
    newBest: status === 'finished' && o.newBest === true,
  };
}

function loadInitial(): InitialState {
  const saved = parseSaved(loadToyState<unknown>(STORAGE_ID, null));
  if (!saved) {
    return {
      phase: 'menu',
      run: { hits: 0, shots: 0, score: 0, bullseyes: 0, target: null },
      best: 0,
      elapsedMs: 0,
      hasSaved: false,
      newBest: false,
      nextTargetId: 0,
    };
  }
  if (saved.status === 'playing') {
    return {
      phase: 'menu',
      run: {
        hits: saved.hits,
        shots: saved.shots,
        score: saved.score,
        bullseyes: saved.bullseyes,
        target: saved.target,
      },
      best: saved.best,
      elapsedMs: saved.elapsedMs,
      hasSaved: true,
      newBest: false,
      nextTargetId: (saved.target?.id ?? 0) + 1,
    };
  }
  return {
    phase: 'finished',
    run: {
      hits: saved.hits,
      shots: saved.shots,
      score: saved.score,
      bullseyes: saved.bullseyes,
      target: null,
    },
    best: saved.best,
    elapsedMs: ROUND_MS,
    hasSaved: false,
    newBest: saved.newBest,
    nextTargetId: 0,
  };
}

function cssVars(values: Record<string, number | string>): CSSProperties {
  return values as unknown as CSSProperties;
}

export function AimTrainer({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const [initial] = useState(loadInitial);
  const [phase, setPhase] = useState<Phase>(initial.phase);
  const [run, setRun] = useState<RunState>(initial.run);
  const [best, setBest] = useState(initial.best);
  const [displayElapsed, setDisplayElapsed] = useState(initial.elapsedMs);
  const [newBest, setNewBest] = useState(initial.newBest);
  const [fx, setFx] = useState<Fx[]>([]);

  const rootRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  const phaseRef = useRef<Phase>(phase);
  const runRef = useRef<RunState>(run);
  const bestRef = useRef(best);
  const newBestRef = useRef(newBest);
  const onGameOverRef = useRef(onGameOver);
  // elapsedRef keeps time accumulated up to the last clock pause / anchor;
  // anchorRef is a performance.now() stamp only while the clock is running.
  const elapsedRef = useRef(initial.elapsedMs);
  const anchorRef = useRef<number | null>(null);
  const targetIdRef = useRef(initial.nextTargetId);
  const fxIdRef = useRef(0);
  const fxTimersRef = useRef<Set<number>>(new Set());
  const lastSaveRef = useRef(0);

  activeRef.current = active;
  phaseRef.current = phase;
  runRef.current = run;
  bestRef.current = best;
  newBestRef.current = newBest;
  onGameOverRef.current = onGameOver;

  const readElapsed = (now: number) => {
    const anchor = anchorRef.current;
    if (anchor == null) return elapsedRef.current;
    return Math.min(ROUND_MS, elapsedRef.current + Math.max(0, now - anchor));
  };

  const startClock = () => {
    if (anchorRef.current == null) anchorRef.current = performance.now();
  };

  const pauseClock = () => {
    if (anchorRef.current == null) return;
    const now = performance.now();
    elapsedRef.current = Math.min(
      ROUND_MS,
      elapsedRef.current + Math.max(0, now - anchorRef.current),
    );
    anchorRef.current = null;
  };

  const saveSnapshot = (status: RunStatus, elapsedMs: number) => {
    const cur = runRef.current;
    const snapshot: SavedAimTrainer = {
      v: 1,
      status,
      elapsedMs: Math.round(clamp(elapsedMs, 0, ROUND_MS)),
      hits: cur.hits,
      shots: cur.shots,
      score: cur.score,
      bullseyes: cur.bullseyes,
      best: bestRef.current,
      target: status === 'playing' ? cur.target : null,
      newBest: status === 'finished' ? newBestRef.current : false,
    };
    saveToyState(STORAGE_ID, snapshot);
  };

  const clearFxTimers = () => {
    fxTimersRef.current.forEach((id) => window.clearTimeout(id));
    fxTimersRef.current.clear();
  };

  const clearFx = () => {
    clearFxTimers();
    setFx([]);
  };

  const pushFx = (kind: FxKind, x: number, y: number, text: string) => {
    const id = fxIdRef.current;
    fxIdRef.current += 1;
    setFx((list) => [...list.slice(-7), { id, kind, x, y, text }]);
    const timer = window.setTimeout(() => {
      fxTimersRef.current.delete(timer);
      setFx((list) => list.filter((item) => item.id !== id));
    }, FX_MS);
    fxTimersRef.current.add(timer);
  };

  const spawnTarget = (previous: Target | null): Target => {
    const field = fieldRef.current;
    const root = rootRef.current;
    let nx = 0.22 + Math.random() * 0.56;
    let ny = 0.22 + Math.random() * 0.56;
    const w = field?.clientWidth ?? 0;
    const h = field?.clientHeight ?? 0;
    if (field && root && w > 60 && h > 60) {
      const progress = readElapsed(performance.now()) / ROUND_MS;
      const minDim = Math.max(1, Math.min(root.clientWidth || w, root.clientHeight || h));
      const rPx = clamp(
        (radiusCq(progress) * minDim) / 100,
        MIN_RADIUS_PX,
        MAX_RADIUS_PX,
      );
      const padX = Math.min(rPx + 4, w / 2);
      const padY = Math.min(rPx + 4, h / 2);
      const avoid = Math.min(w, h) * 0.26;
      let candidate = { x: 0.5, y: 0.5 };
      for (let i = 0; i < 14; i += 1) {
        const cx = padX + Math.random() * Math.max(0, w - padX * 2);
        const cy = padY + Math.random() * Math.max(0, h - padY * 2);
        candidate = { x: cx / w, y: cy / h };
        if (!previous) break;
        const dx = (candidate.x - previous.x) * w;
        const dy = (candidate.y - previous.y) * h;
        if (Math.hypot(dx, dy) >= avoid) break;
      }
      nx = candidate.x;
      ny = candidate.y;
    }
    const id = targetIdRef.current;
    targetIdRef.current += 1;
    return {
      id,
      x: Math.round(clamp(nx, 0, 1) * 10000) / 10000,
      y: Math.round(clamp(ny, 0, 1) * 10000) / 10000,
    };
  };

  const finishRound = () => {
    if (phaseRef.current !== 'playing') return;
    anchorRef.current = null;
    elapsedRef.current = ROUND_MS;
    clearFx();
    const cur = runRef.current;
    const previousBest = bestRef.current;
    const nextBest = Math.max(previousBest, cur.score);
    const isNewBest = cur.score > previousBest;
    const nextRun: RunState = { ...cur, target: null };
    bestRef.current = nextBest;
    newBestRef.current = isNewBest;
    runRef.current = nextRun;
    phaseRef.current = 'finished';
    setRun(nextRun);
    setBest(nextBest);
    setNewBest(isNewBest);
    setDisplayElapsed(ROUND_MS);
    setPhase('finished');
    // Persist before notifying: the drawer may unmount this card immediately.
    saveSnapshot('finished', ROUND_MS);
    const accuracy = cur.shots > 0 ? Math.round((cur.hits / cur.shots) * 100) : 0;
    onGameOverRef.current?.(cur.score, {
      accuracy,
      hits: cur.hits,
      shots: cur.shots,
      bullseyes: cur.bullseyes,
    });
  };

  // Round clock: runs only while the card is active and a round is live.
  useEffect(() => {
    if (!active || phase !== 'playing') return undefined;
    startClock();
    lastSaveRef.current = performance.now();
    let raf = 0;
    let lastBucket = Math.ceil(Math.max(0, ROUND_MS - readElapsed(performance.now())) / 50);
    const tick = () => {
      if (phaseRef.current !== 'playing' || !activeRef.current) return;
      const now = performance.now();
      const elapsed = readElapsed(now);
      if (elapsed >= ROUND_MS) {
        finishRound();
        return;
      }
      const bucket = Math.ceil((ROUND_MS - elapsed) / 50);
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        setDisplayElapsed(elapsed);
      }
      if (now - lastSaveRef.current >= 1000) {
        lastSaveRef.current = now;
        saveSnapshot('playing', elapsed);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      pauseClock();
      if (phaseRef.current === 'playing' && runRef.current.target) {
        setDisplayElapsed(elapsedRef.current);
        saveSnapshot('playing', elapsedRef.current);
      }
    };
    // Clock helpers only read refs and stable state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, phase]);

  // Persist a live round when the card unmounts or is swiped out of view.
  useEffect(
    () => () => {
      clearFxTimers();
      if (phaseRef.current === 'playing' && runRef.current.target) {
        const elapsed =
          anchorRef.current != null ? readElapsed(performance.now()) : elapsedRef.current;
        saveSnapshot('playing', elapsed);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  );

  const startFresh = () => {
    if (!activeRef.current) return;
    clearFx();
    anchorRef.current = null;
    elapsedRef.current = 0;
    const target = spawnTarget(null);
    const nextRun: RunState = { hits: 0, shots: 0, score: 0, bullseyes: 0, target };
    runRef.current = nextRun;
    newBestRef.current = false;
    phaseRef.current = 'playing';
    setRun(nextRun);
    setNewBest(false);
    setDisplayElapsed(0);
    setPhase('playing');
    startClock();
    lastSaveRef.current = performance.now();
    saveSnapshot('playing', 0);
  };

  const continueRun = () => {
    if (!activeRef.current) return;
    if (phaseRef.current !== 'menu' || !runRef.current.target) return;
    clearFx();
    elapsedRef.current = clamp(elapsedRef.current, 0, ROUND_MS - 1);
    phaseRef.current = 'playing';
    setPhase('playing');
    startClock();
    lastSaveRef.current = performance.now();
    setDisplayElapsed(elapsedRef.current);
  };

  const hitTarget = (bullseye = false) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = runRef.current;
    if (!cur.target) return;
    const elapsed = readElapsed(performance.now());
    if (elapsed >= ROUND_MS) {
      finishRound();
      return;
    }
    const hit = cur.target;
    const points = bullseye ? BULLSEYE_POINTS : HIT_POINTS;
    const nextRun: RunState = {
      hits: cur.hits + 1,
      shots: cur.shots + 1,
      score: cur.score + points,
      bullseyes: cur.bullseyes + (bullseye ? 1 : 0),
      target: spawnTarget(hit),
    };
    runRef.current = nextRun;
    setRun(nextRun);
    setDisplayElapsed(elapsed);
    pushFx(bullseye ? 'bullseye' : 'hit', hit.x, hit.y, `+${points}`);
    saveSnapshot('playing', elapsed);
  };

  const onTargetPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const radius = Math.min(rect.width, rect.height) / 2;
    const distance = Math.hypot(
      e.clientX - (rect.left + rect.width / 2),
      e.clientY - (rect.top + rect.height / 2),
    );
    hitTarget(radius > 0 && distance <= radius * BULLSEYE_RATIO);
  };

  const onTargetClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    // Keyboard activation (Enter / Space) is a click with detail 0; pointer
    // clicks were already scored on pointerdown.
    if (e.detail !== 0) return;
    hitTarget(false);
  };

  const onFieldPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.button !== 0 || !e.isPrimary) return;
    if (e.target instanceof Element && e.target.closest('.aim-target')) return;
    const cur = runRef.current;
    if (!cur.target) return;
    e.preventDefault();
    const elapsed = readElapsed(performance.now());
    if (elapsed >= ROUND_MS) {
      finishRound();
      return;
    }
    const rect = fieldRef.current?.getBoundingClientRect();
    let x = 0.5;
    let y = 0.5;
    if (rect && rect.width > 0 && rect.height > 0) {
      x = clamp((e.clientX - rect.left) / rect.width, 0.03, 0.97);
      y = clamp((e.clientY - rect.top) / rect.height, 0.03, 0.97);
    }
    const nextRun: RunState = { ...cur, shots: cur.shots + 1 };
    runRef.current = nextRun;
    setRun(nextRun);
    setDisplayElapsed(elapsed);
    pushFx('miss', x, y, '×');
    saveSnapshot('playing', elapsed);
  };

  const remainingMs = Math.max(0, ROUND_MS - displayElapsed);
  const timeRatio = clamp(remainingMs / ROUND_MS, 0, 1);
  const timeText = (remainingMs / 1000).toFixed(1);
  const accuracy = run.shots > 0 ? Math.round((run.hits / run.shots) * 100) : null;
  const accuracyText = accuracy == null ? '—' : `${accuracy}%`;
  const lowTime = phase === 'playing' && remainingMs <= LOW_TIME_MS;
  const targetRadius = radiusCq(displayElapsed / ROUND_MS);
  const hasSaved = initial.hasSaved;
  const finished = phase === 'finished';
  const panelAccuracy = accuracy ?? 0;

  const targetStyle = run.target
    ? cssVars({
        '--tx': run.target.x * 100,
        '--ty': run.target.y * 100,
        '--tr': targetRadius,
      })
    : undefined;

  const t = {
    name: lang === 'zh' ? '瞄准训练' : lang === 'yue' ? '瞄準訓練' : 'Aim Trainer',
    tagline:
      lang === 'zh'
        ? '20 秒 · 命中 +1 · 正中靶心 +3'
        : lang === 'yue'
          ? '20 秒 · 命中 +1 · 正中靶心 +3'
          : '20 seconds · hit +1 · bullseye +3',
    acc: lang === 'zh' ? '命中率' : lang === 'yue' ? '命中率' : 'Acc',
    hits: lang === 'zh' ? '命中' : lang === 'yue' ? '命中' : 'Hits',
    newBest: lang === 'zh' ? '新纪录' : lang === 'yue' ? '新紀錄' : 'New best',
    targetAria: lang === 'zh' ? '靶心' : lang === 'yue' ? '靶心' : 'Target',
    savedInfo: (sec: string, score: number) =>
      lang === 'zh'
        ? `剩余 ${sec} 秒 · 得分 ${score}`
        : lang === 'yue'
          ? `仲有 ${sec} 秒 · 得分 ${score}`
          : `${sec}s left · ${score} pts`,
  };

  return (
    <div
      ref={rootRef}
      className={`toy-game toy-aim${active ? '' : ' is-inactive'}${
        phase === 'playing' ? ' is-playing' : ''
      }`}
    >
      <div className="aim-shell">
        <header className={`aim-hud${lowTime ? ' is-low' : ''}`}>
          <div className="aim-hud-row">
            <div className="aim-stat aim-stat-time">
              <span className="aim-label">
                <Timer size="1em" aria-hidden="true" />
                {s.time}
              </span>
              <span className="aim-value">
                {timeText}
                <span className="aim-unit">s</span>
              </span>
            </div>
            <div className="aim-stats">
              <div className="aim-stat">
                <span className="aim-label">{s.score}</span>
                <span className="aim-value aim-value-pop" key={run.score}>
                  {run.score}
                </span>
              </div>
              <div className="aim-stat">
                <span className="aim-label">{t.acc}</span>
                <span className="aim-value">{accuracyText}</span>
              </div>
              <div className="aim-stat">
                <span className="aim-label">{s.best}</span>
                <span className="aim-value">{best}</span>
              </div>
            </div>
            <button
              type="button"
              className="aim-restart"
              aria-label={s.restart}
              title={s.restart}
              disabled={!active || phase !== 'playing'}
              onClick={startFresh}
            >
              <RotateCcw size="1em" aria-hidden="true" />
            </button>
          </div>
          <div className="aim-timebar" aria-hidden="true">
            <span style={{ transform: `scaleX(${timeRatio})` }} />
          </div>
        </header>

        <div className="aim-stage">
          <div
            ref={fieldRef}
            className="aim-field"
            onPointerDown={onFieldPointerDown}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="aim-grid" aria-hidden="true" />
            <div className="aim-reticle" aria-hidden="true">
              <span className="aim-reticle-ring" />
            </div>

            {fx.map((item) => (
              <div
                key={item.id}
                className={`aim-fx is-${item.kind}`}
                style={cssVars({ '--fx': item.x * 100, '--fy': item.y * 100 })}
                aria-hidden="true"
              >
                <span className="aim-fx-ring" />
                <span className="aim-fx-text">{item.text}</span>
              </div>
            ))}

            {phase === 'playing' && run.target && (
              <button
                key={run.target.id}
                type="button"
                className="aim-target"
                aria-label={t.targetAria}
                style={targetStyle}
                onPointerDown={onTargetPointerDown}
                onClick={onTargetClick}
                onContextMenu={(e) => e.preventDefault()}
              />
            )}
          </div>

          {phase === 'menu' && (
            <div className="aim-overlay">
              <div className="aim-panel" role="group" aria-label={t.name}>
                <div className="aim-panel-icon">
                  <Crosshair size="1em" aria-hidden="true" />
                </div>
                <div className="aim-panel-title">{t.name}</div>
                <div className="aim-panel-sub">
                  {hasSaved
                    ? t.savedInfo((remainingMs / 1000).toFixed(1), run.score)
                    : t.tagline}
                </div>
                <button
                  type="button"
                  className="aim-primary"
                  disabled={!active}
                  onClick={hasSaved ? continueRun : startFresh}
                >
                  {!active ? s.slide : hasSaved ? s.continue : s.start}
                </button>
                {hasSaved && (
                  <button
                    type="button"
                    className="aim-ghost"
                    disabled={!active}
                    onClick={startFresh}
                  >
                    {s.newGame}
                  </button>
                )}
              </div>
            </div>
          )}

          {finished && (
            <div className="aim-overlay aim-overlay-finish">
              <div className="aim-panel aim-panel-finish" role="group" aria-label={s.gameOver}>
                <div className="aim-panel-eyebrow">
                  <span className="aim-panel-icon is-sm">
                    <Trophy size="1em" aria-hidden="true" />
                  </span>
                  <span>{s.gameOver}</span>
                  {newBest && (
                    <span className="aim-newbest">
                      <Sparkles size="1em" aria-hidden="true" />
                      {t.newBest}
                    </span>
                  )}
                </div>
                <div className="aim-scoreline">
                  <span className="aim-score-label">{s.score}</span>
                  <span className="aim-score-value">{run.score}</span>
                </div>
                <div className="aim-results">
                  <div className="aim-result">
                    <span className="aim-result-label">{t.acc}</span>
                    <span className="aim-result-value">{panelAccuracy}%</span>
                  </div>
                  <div className="aim-result">
                    <span className="aim-result-label">{t.hits}</span>
                    <span className="aim-result-value">
                      {run.hits}/{run.shots}
                    </span>
                  </div>
                  <div className="aim-result">
                    <span className="aim-result-label">{s.best}</span>
                    <span className="aim-result-value">{best}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="aim-primary"
                  disabled={!active}
                  onClick={startFresh}
                >
                  {active ? s.playAgain : s.slide}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!active && (
        <div className="aim-inactive" aria-hidden="true">
          <div className="aim-inactive-card">
            <span className="aim-inactive-title">
              <Pause size="1em" aria-hidden="true" />
              {s.paused}
            </span>
            <span className="aim-inactive-pill">{s.slide}</span>
          </div>
        </div>
      )}
    </div>
  );
}
