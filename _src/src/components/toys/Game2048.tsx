import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Game2048.css';

const SIZE = 4;
const CELLS = SIZE * SIZE;
const STORAGE_ID = 'game2048';
const BEST_ID = 'game2048:best';
const TARGET = 2048;

type Dir = 'left' | 'right' | 'up' | 'down';
type Phase = 'menu' | 'playing' | 'over';
type RunStatus = 'playing' | 'over';

interface Saved2048 {
  v: 1;
  grid: number[];
  score: number;
  status: RunStatus;
  reached2048: boolean;
  keepPlaying: boolean;
  moves: number;
}

interface Fx {
  token: number;
  spawned: number | null;
  merged: number[];
}

interface SwipeStart {
  id: number;
  x: number;
  y: number;
}

/* ---------- pure game helpers ---------- */

function emptyGrid(): number[] {
  return new Array<number>(CELLS).fill(0);
}

function addRandomTile(grid: number[]): { grid: number[]; index: number } {
  const next = grid.slice();
  const empty: number[] = [];
  for (let i = 0; i < CELLS; i += 1) {
    if (next[i] === 0) empty.push(i);
  }
  if (empty.length === 0) return { grid: next, index: -1 };
  const index = empty[Math.floor(Math.random() * empty.length)];
  next[index] = Math.random() < 0.9 ? 2 : 4;
  return { grid: next, index };
}

function createRun(): Saved2048 {
  let grid = emptyGrid();
  grid = addRandomTile(grid).grid;
  grid = addRandomTile(grid).grid;
  return {
    v: 1,
    grid,
    score: 0,
    status: 'playing',
    reached2048: false,
    keepPlaying: false,
    moves: 0,
  };
}

function hasMoves(grid: number[]): boolean {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const v = grid[r * SIZE + c];
      if (v === 0) return true;
      if (c + 1 < SIZE && grid[r * SIZE + c + 1] === v) return true;
      if (r + 1 < SIZE && grid[(r + 1) * SIZE + c] === v) return true;
    }
  }
  return false;
}

function maxTile(grid: number[]): number {
  let top = 0;
  for (const v of grid) {
    if (v > top) top = v;
  }
  return top;
}

/** Cell index for a position in a row/column read from the destination edge inward. */
function lineCell(dir: Dir, line: number, pos: number): number {
  if (dir === 'left') return line * SIZE + pos;
  if (dir === 'right') return line * SIZE + (SIZE - 1 - pos);
  if (dir === 'up') return pos * SIZE + line;
  return (SIZE - 1 - pos) * SIZE + line;
}

function slide(
  grid: number[],
  dir: Dir,
): { grid: number[]; gain: number; changed: boolean; merged: number[] } {
  const next = grid.slice();
  const merged: number[] = [];
  let gain = 0;
  let changed = false;

  for (let line = 0; line < SIZE; line += 1) {
    const values: number[] = [];
    for (let pos = 0; pos < SIZE; pos += 1) {
      const v = grid[lineCell(dir, line, pos)];
      if (v !== 0) values.push(v);
    }

    const out: number[] = [];
    const outMerged: boolean[] = [];
    for (let i = 0; i < values.length; i += 1) {
      if (i + 1 < values.length && values[i] === values[i + 1]) {
        const value = values[i] * 2;
        out.push(value);
        outMerged.push(true);
        gain += value;
        i += 1;
      } else {
        out.push(values[i]);
        outMerged.push(false);
      }
    }
    while (out.length < SIZE) {
      out.push(0);
      outMerged.push(false);
    }

    for (let pos = 0; pos < SIZE; pos += 1) {
      const idx = lineCell(dir, line, pos);
      if (next[idx] !== out[pos]) changed = true;
      next[idx] = out[pos];
      if (outMerged[pos]) merged.push(idx);
    }
  }

  return { grid: next, gain, changed, merged };
}

/* ---------- persistence ---------- */

function isTileValue(v: unknown): v is number {
  return (
    typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= 0 &&
    v <= 1048576 &&
    (v === 0 || (v & (v - 1)) === 0)
  );
}

function parseSaved2048(raw: unknown): Saved2048 | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;
  if (!Array.isArray(o.grid) || o.grid.length !== CELLS || !o.grid.every(isTileValue)) return null;
  if (typeof o.score !== 'number' || !Number.isFinite(o.score) || o.score < 0) return null;
  if (o.status !== 'playing' && o.status !== 'over') return null;
  if (typeof o.reached2048 !== 'boolean' || typeof o.keepPlaying !== 'boolean') return null;
  if (typeof o.moves !== 'number' || !Number.isFinite(o.moves) || o.moves < 0) return null;

  const grid = o.grid.slice();
  // A full board with no merges is finished even if it was saved as playing.
  const status: RunStatus = o.status === 'playing' && !hasMoves(grid) ? 'over' : o.status;
  return {
    v: 1,
    grid,
    score: o.score,
    status,
    reached2048: o.reached2048,
    keepPlaying: o.keepPlaying,
    moves: o.moves,
  };
}

function loadBest(): number {
  const raw = loadToyState<unknown>(BEST_ID, 0);
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function loadInitial(): {
  board: Saved2048;
  phase: Phase;
  best: number;
  storedBest: number;
  hasSaved: boolean;
} {
  const saved = parseSaved2048(loadToyState<unknown>(STORAGE_ID, null));
  const storedBest = loadBest();
  const board = saved ?? createRun();
  const phase: Phase = saved ? (saved.status === 'over' ? 'over' : 'menu') : 'menu';
  return {
    board,
    phase,
    best: Math.max(storedBest, saved?.score ?? 0),
    storedBest,
    hasSaved: saved !== null,
  };
}

function tileValueClass(value: number): string {
  return ` g2048-v${value > TARGET ? 'super' : value}`;
}

function tileSizeClass(value: number): string {
  const len = String(value).length;
  if (len >= 5) return ' is-len5';
  if (len === 4) return ' is-len4';
  if (len === 3) return ' is-len3';
  return '';
}

export function Game2048({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const [initial] = useState(loadInitial);
  const [board, setBoard] = useState<Saved2048>(initial.board);
  const [phase, setPhase] = useState<Phase>(initial.phase);
  const [best, setBest] = useState(initial.best);
  const [fx, setFx] = useState<Fx | null>(null);

  const boardRef = useRef(board);
  const bestRef = useRef(best);
  const activeRef = useRef(active);
  const phaseRef = useRef(phase);
  activeRef.current = active;
  phaseRef.current = phase;

  const fxSeqRef = useRef(0);
  const swipeRef = useRef<SwipeStart | null>(null);

  // The best score lives under its own key; make sure a restored run lifts it.
  useEffect(() => {
    if (initial.best > initial.storedBest) saveToyState(BEST_ID, initial.best);
  }, [initial.best, initial.storedBest]);

  const updateBest = (score: number) => {
    if (score > bestRef.current) {
      bestRef.current = score;
      setBest(score);
      saveToyState(BEST_ID, score);
    }
  };

  const persist = (next: Saved2048) => {
    boardRef.current = next;
    setBoard(next);
    saveToyState(STORAGE_ID, next);
  };

  const finishRun = (next: Saved2048) => {
    const overBoard: Saved2048 = { ...next, status: 'over' };
    boardRef.current = overBoard;
    setBoard(overBoard);
    saveToyState(STORAGE_ID, overBoard);
    phaseRef.current = 'over';
    setPhase('over');
    onGameOver?.(overBoard.score, { bestTile: maxTile(overBoard.grid) });
  };

  const move = (dir: Dir) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing') return;
    if (cur.reached2048 && !cur.keepPlaying) return;

    const result = slide(cur.grid, dir);
    if (!result.changed) return;

    const spawned = addRandomTile(result.grid);
    const score = cur.score + result.gain;
    const reachedNow = cur.reached2048 || spawned.grid.some((v) => v >= TARGET);
    const milestone = reachedNow && !cur.reached2048;
    const moves = cur.moves + 1;
    const over = !hasMoves(spawned.grid);

    fxSeqRef.current += 1;
    setFx({ token: fxSeqRef.current, spawned: spawned.index, merged: result.merged });
    updateBest(score);

    if (milestone) {
      // Pause the run behind the 2048 celebration until the player continues.
      persist({
        ...cur,
        grid: spawned.grid,
        score,
        moves,
        reached2048: true,
        keepPlaying: false,
        status: 'playing',
      });
      return;
    }

    const next: Saved2048 = {
      ...cur,
      grid: spawned.grid,
      score,
      moves,
      reached2048: reachedNow,
      status: over ? 'over' : 'playing',
    };
    if (over) finishRun(next);
    else persist(next);
  };

  const continueAfterWin = () => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing' || !cur.reached2048 || cur.keepPlaying) return;
    const next: Saved2048 = { ...cur, keepPlaying: true };
    if (!hasMoves(cur.grid)) finishRun(next);
    else persist(next);
  };

  const startNew = () => {
    if (!activeRef.current) return;
    swipeRef.current = null;
    const fresh = createRun();
    fxSeqRef.current += 1;
    setFx(null);
    persist(fresh);
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  const continueRun = () => {
    if (!activeRef.current) return;
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  // Keyboard controls (Arrow keys + WASD). Re-bound after each render so `move` is fresh.
  useEffect(() => {
    if (!active || phase !== 'playing') return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      let dir: Dir | null = null;
      switch (e.key) {
        case 'ArrowLeft':
          dir = 'left';
          break;
        case 'ArrowRight':
          dir = 'right';
          break;
        case 'ArrowUp':
          dir = 'up';
          break;
        case 'ArrowDown':
          dir = 'down';
          break;
        default:
          break;
      }
      if (!dir) {
        switch (e.code) {
          case 'KeyA':
            dir = 'left';
            break;
          case 'KeyD':
            dir = 'right';
            break;
          case 'KeyW':
            dir = 'up';
            break;
          case 'KeyS':
            dir = 'down';
            break;
          default:
            break;
        }
      }
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Drop any half-finished swipe when the card slides away or the phase changes.
  useEffect(() => {
    if (!active || phase !== 'playing') swipeRef.current = null;
  }, [active, phase]);

  const onBoardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing' || (cur.reached2048 && !cur.keepPlaying)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (swipeRef.current) return;
    swipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture is a convenience; swipes still work without it
    }
  };

  const onBoardPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    if (!start || start.id !== e.pointerId) return;
    swipeRef.current = null;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const threshold = e.pointerType === 'mouse' ? 32 : 22;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    if (Math.abs(dx) >= Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  };

  const onBoardPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    if (start && start.id === e.pointerId) swipeRef.current = null;
  };

  const topTile = maxTile(board.grid);
  const milestonePending = phase === 'playing' && board.reached2048 && !board.keepPlaying;

  const t = {
    tagline:
      lang === 'zh'
        ? '合并方块，凑出 2048。'
        : lang === 'yue'
          ? '合併方塊，湊出 2048。'
          : 'Join the tiles and reach 2048.',
    controls:
      lang === 'zh'
        ? '方向键 / WASD · 触屏滑动'
        : lang === 'yue'
          ? '方向鍵 / WASD · 觸屏滑動'
          : 'Arrow keys / WASD · swipe on touch',
    winTitle:
      lang === 'zh' ? '你合出了 2048！' : lang === 'yue' ? '你合到 2048 喇！' : 'You reached 2048!',
    winSub:
      lang === 'zh'
        ? '可以继续玩到无路可走。'
        : lang === 'yue'
          ? '可以繼續玩到冇路行。'
          : 'Play on until no moves remain.',
    topTile: lang === 'zh' ? '最大方块' : lang === 'yue' ? '最大方塊' : 'Top tile',
  };

  const cells = board.grid.map((value, i) => {
    const animated = fx != null && (fx.spawned === i || fx.merged.includes(i));
    const animClass =
      fx != null && fx.spawned === i ? ' is-new' : fx != null && fx.merged.includes(i) ? ' is-merged' : '';
    return (
      <div className="g2048-cell" key={i}>
        {value > 0 && (
          <div
            key={animated ? `${i}-${fx?.token ?? 0}` : `${i}-s`}
            className={`g2048-tile${tileValueClass(value)}${tileSizeClass(value)}${animClass}`}
          >
            {value}
          </div>
        )}
      </div>
    );
  });

  return (
    <div className={`toy-game toy-2048${active ? '' : ' is-inactive'}`}>
      <div className="g2048-shell">
        <header className="g2048-head">
          <div className="g2048-brand" aria-hidden="true">
            2048
          </div>
          <div className="g2048-head-right">
            <div className="g2048-stat">
              <span className="g2048-stat-label">{s.score}</span>
              <span className="g2048-stat-value">{board.score}</span>
            </div>
            <div className="g2048-stat">
              <span className="g2048-stat-label">{s.best}</span>
              <span className="g2048-stat-value">{best}</span>
            </div>
            <button
              type="button"
              className="g2048-tool"
              aria-label={s.restart}
              title={s.restart}
              disabled={!active || phase !== 'playing' || milestonePending}
              onClick={startNew}
            >
              <RotateCcw size="1em" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="g2048-stage">
          <div
            className="g2048-board"
            role="group"
            aria-label="2048"
            onPointerDown={onBoardPointerDown}
            onPointerUp={onBoardPointerUp}
            onPointerCancel={onBoardPointerCancel}
            onContextMenu={(e) => e.preventDefault()}
          >
            {cells}
          </div>

          {phase === 'menu' && (
            <div className="g2048-overlay">
              <div className="g2048-panel" role="group" aria-label="2048">
                <div className="g2048-menu-mark" aria-hidden="true">
                  2048
                </div>
                <div className="g2048-panel-sub">{t.tagline}</div>
                <div className="g2048-panel-hint">{t.controls}</div>
                <button
                  type="button"
                  className="g2048-primary"
                  disabled={!active}
                  onClick={initial.hasSaved ? continueRun : startNew}
                >
                  {!active ? s.slide : initial.hasSaved ? s.continue : s.start}
                </button>
                {initial.hasSaved && (
                  <button
                    type="button"
                    className="g2048-ghost"
                    disabled={!active}
                    onClick={startNew}
                  >
                    {s.newGame}
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === 'over' && (
            <div className="g2048-overlay">
              <div className="g2048-panel" role="group" aria-label={s.gameOver}>
                <div className={`g2048-badge${tileValueClass(topTile)}${tileSizeClass(topTile)}`}>
                  {topTile}
                </div>
                <div className="g2048-panel-title">{s.gameOver}</div>
                <div className="g2048-score-big">
                  <span className="g2048-score-label">{s.score}</span>
                  <span className="g2048-score-num">{board.score}</span>
                </div>
                <div className="g2048-meta">
                  <span>
                    {s.best} <strong>{best}</strong>
                  </span>
                  <span className="g2048-meta-sep" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {t.topTile} <strong>{topTile}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="g2048-primary"
                  disabled={!active}
                  onClick={startNew}
                >
                  {active ? s.playAgain : s.slide}
                </button>
              </div>
            </div>
          )}

          {milestonePending && (
            <div className="g2048-overlay">
              <div className="g2048-panel" role="group" aria-label={s.win}>
                <div className="g2048-badge g2048-v2048 is-len4">2048</div>
                <div className="g2048-eyebrow">{s.win}</div>
                <div className="g2048-panel-title">{t.winTitle}</div>
                <div className="g2048-panel-sub">{t.winSub}</div>
                <div className="g2048-panel-actions">
                  <button
                    type="button"
                    className="g2048-primary"
                    disabled={!active}
                    onClick={continueAfterWin}
                  >
                    {active ? s.continue : s.slide}
                  </button>
                  <button
                    type="button"
                    className="g2048-ghost"
                    disabled={!active}
                    onClick={startNew}
                  >
                    {s.newGame}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {!active && (
        <div className="g2048-inactive" aria-hidden="true">
          <span className="g2048-inactive-pill">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
