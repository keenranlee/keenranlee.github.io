import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Tetris.css';

const COLS = 10;
const ROWS = 20;
const CELLS = COLS * ROWS;
const STORAGE_ID = 'tetris';
const BEST_ID = 'tetris:best';
const PREVIEW_SIDE = 4;
const LINE_SCORES = [0, 100, 300, 500, 800] as const;
const GRAVITY_MS = [800, 720, 630, 550, 470, 380, 300, 220, 130, 100, 85, 70] as const;
const KICKS: Cell[] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [-2, 0],
  [2, 0],
  [0, -1],
];
const BAG_IDS: PieceId[] = [1, 2, 3, 4, 5, 6, 7];

type PieceId = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** [x, y] offset inside the piece's rotation box. */
type Cell = [number, number];
type Phase = 'menu' | 'playing' | 'over';
type RunStatus = 'playing' | 'over';

interface Piece {
  id: PieceId;
  rot: number;
  x: number;
  y: number;
}

interface GameState {
  board: number[];
  piece: Piece;
  next: PieceId;
  bag: PieceId[];
  score: number;
  lines: number;
  level: number;
  status: RunStatus;
}

interface SavedTetris extends GameState {
  v: 1;
}

interface LockOutcome {
  state: GameState;
  over: boolean;
}

interface InitialState {
  state: GameState;
  phase: Phase;
  best: number;
  storedBest: number;
  hasSaved: boolean;
}

interface PieceDef {
  size: number;
  /** Four clockwise rotation states (0 = spawn). */
  rots: Cell[][];
}

/* ---------- piece tables ---------- */

// 1 I, 2 J, 3 L, 4 O, 5 S, 6 T, 7 Z
const SHAPES: Record<PieceId, string[]> = {
  1: ['0000', '1111', '0000', '0000'],
  2: ['100', '111', '000'],
  3: ['001', '111', '000'],
  4: ['11', '11'],
  5: ['011', '110', '000'],
  6: ['010', '111', '000'],
  7: ['110', '011', '000'],
};

function buildDef(id: PieceId): PieceDef {
  const rows = SHAPES[id];
  const size = rows.length;
  let cells: Cell[] = [];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (rows[y][x] === '1') cells.push([x, y]);
    }
  }
  const rots: Cell[][] = [];
  for (let r = 0; r < 4; r += 1) {
    rots.push(cells);
    cells = cells
      .map(([x, y]): Cell => [size - 1 - y, x])
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  return { size, rots };
}

const PIECES: Record<PieceId, PieceDef> = {
  1: buildDef(1),
  2: buildDef(2),
  3: buildDef(3),
  4: buildDef(4),
  5: buildDef(5),
  6: buildDef(6),
  7: buildDef(7),
};

/** 4×4 mini-grid occupancy for the "next" preview (trimmed + centred). */
function buildPreview(id: PieceId): boolean[] {
  const cells = PIECES[id].rots[0];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cells) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const offX = Math.floor((PREVIEW_SIDE - w) / 2);
  const offY = Math.floor((PREVIEW_SIDE - h) / 2);
  const on = new Array<boolean>(PREVIEW_SIDE * PREVIEW_SIDE).fill(false);
  for (const [x, y] of cells) {
    const px = x - minX + offX;
    const py = y - minY + offY;
    on[py * PREVIEW_SIDE + px] = true;
  }
  return on;
}

const PREVIEWS: Record<PieceId, boolean[]> = {
  1: buildPreview(1),
  2: buildPreview(2),
  3: buildPreview(3),
  4: buildPreview(4),
  5: buildPreview(5),
  6: buildPreview(6),
  7: buildPreview(7),
};

/* ---------- pure game helpers ---------- */

function shapeOf(piece: Piece): Cell[] {
  return PIECES[piece.id].rots[piece.rot];
}

function collides(board: number[], piece: Piece): boolean {
  for (const [cx, cy] of shapeOf(piece)) {
    const x = piece.x + cx;
    const y = piece.y + cy;
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y >= 0 && board[y * COLS + x] !== 0) return true;
  }
  return false;
}

function spawnPiece(id: PieceId): Piece {
  return { id, rot: 0, x: Math.floor((COLS - PIECES[id].size) / 2), y: 0 };
}

function refillBag(): PieceId[] {
  const bag = BAG_IDS.slice();
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function drawFromBag(bag: PieceId[]): { id: PieceId; bag: PieceId[] } {
  const pool = bag.length > 0 ? bag.slice() : refillBag();
  const id = pool.shift() as PieceId;
  return { id, bag: pool };
}

function createRun(): GameState {
  const first = drawFromBag([]);
  const second = drawFromBag(first.bag);
  return {
    board: new Array<number>(CELLS).fill(0),
    piece: spawnPiece(first.id),
    next: second.id,
    bag: second.bag,
    score: 0,
    lines: 0,
    level: 1,
    status: 'playing',
  };
}

function tryMove(state: GameState, dx: number, dy: number): GameState | null {
  const piece: Piece = { ...state.piece, x: state.piece.x + dx, y: state.piece.y + dy };
  if (collides(state.board, piece)) return null;
  return { ...state, piece };
}

function tryRotate(state: GameState, dir: 1 | -1): GameState | null {
  const rot = (state.piece.rot + dir + 4) % 4;
  for (const [dx, dy] of KICKS) {
    const piece: Piece = { id: state.piece.id, rot, x: state.piece.x + dx, y: state.piece.y + dy };
    if (!collides(state.board, piece)) return { ...state, piece };
  }
  return null;
}

function dropDistance(board: number[], piece: Piece): number {
  let dist = 0;
  while (!collides(board, { ...piece, y: piece.y + dist + 1 })) dist += 1;
  return dist;
}

/** Lock the active piece, clear full rows, score, then spawn the next piece. */
function lockPiece(cur: GameState): LockOutcome {
  const board = cur.board.slice();
  for (const [cx, cy] of shapeOf(cur.piece)) {
    const x = cur.piece.x + cx;
    const y = cur.piece.y + cy;
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) board[y * COLS + x] = cur.piece.id;
  }

  let cleared = 0;
  const kept: number[] = [];
  for (let y = 0; y < ROWS; y += 1) {
    let full = true;
    for (let x = 0; x < COLS; x += 1) {
      if (board[y * COLS + x] === 0) {
        full = false;
        break;
      }
    }
    if (full) {
      cleared += 1;
    } else {
      for (let x = 0; x < COLS; x += 1) kept.push(board[y * COLS + x]);
    }
  }

  let nextBoard = board;
  if (cleared > 0) {
    const fresh = new Array<number>(cleared * COLS).fill(0);
    nextBoard = fresh.concat(kept);
  }

  const lines = cur.lines + cleared;
  const score = cur.score + (LINE_SCORES[cleared] ?? 0) * cur.level;
  const level = Math.floor(lines / 10) + 1;
  const drawn = drawFromBag(cur.bag);
  const piece = spawnPiece(cur.next);
  const over = collides(nextBoard, piece);

  return {
    state: {
      board: nextBoard,
      piece,
      next: drawn.id,
      bag: drawn.bag,
      score,
      lines,
      level,
      status: over ? 'over' : 'playing',
    },
    over,
  };
}

function gravityMs(level: number): number {
  const index = Math.min(GRAVITY_MS.length - 1, Math.max(0, level - 1));
  return GRAVITY_MS[index];
}

/* ---------- persistence ---------- */

function isPieceId(v: unknown): v is PieceId {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 7;
}

function isWholeNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function toSaved(state: GameState): SavedTetris {
  return {
    v: 1,
    board: state.board,
    piece: state.piece,
    next: state.next,
    bag: state.bag,
    score: state.score,
    lines: state.lines,
    level: state.level,
    status: state.status,
  };
}

function parseSaved(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;

  if (!Array.isArray(o.board) || o.board.length !== CELLS) return null;
  const board: number[] = [];
  for (const cell of o.board) {
    if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell > 7) return null;
    board.push(cell);
  }

  if (o.status !== 'playing' && o.status !== 'over') return null;
  if (!isPieceId(o.next)) return null;

  if (!o.piece || typeof o.piece !== 'object') return null;
  const p = o.piece as Record<string, unknown>;
  if (!isPieceId(p.id)) return null;
  if (typeof p.rot !== 'number' || !Number.isInteger(p.rot) || p.rot < 0 || p.rot > 3) return null;
  if (typeof p.x !== 'number' || !Number.isInteger(p.x) || p.x < -2 || p.x > COLS + 2) return null;
  if (typeof p.y !== 'number' || !Number.isInteger(p.y) || p.y < -4 || p.y > ROWS + 2) return null;
  const piece: Piece = { id: p.id, rot: p.rot, x: p.x, y: p.y };

  if (!isWholeNumber(o.score) || !isWholeNumber(o.lines)) return null;
  if (typeof o.level !== 'number' || !Number.isInteger(o.level) || o.level < 1) return null;

  const bag: PieceId[] = [];
  if (Array.isArray(o.bag)) {
    for (const item of o.bag) {
      if (isPieceId(item)) bag.push(item);
    }
  }

  // A saved "playing" run whose piece already collides is treated as finished.
  const status: RunStatus = o.status === 'playing' && collides(board, piece) ? 'over' : o.status;

  return {
    board,
    piece,
    next: o.next,
    bag,
    score: o.score,
    lines: o.lines,
    level: Math.floor(o.lines / 10) + 1,
    status,
  };
}

function loadBest(): number {
  const raw = loadToyState<unknown>(BEST_ID, 0);
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function loadInitial(): InitialState {
  const saved = parseSaved(loadToyState<unknown>(STORAGE_ID, null));
  const storedBest = loadBest();
  const state = saved ?? createRun();
  const phase: Phase = saved ? (saved.status === 'over' ? 'over' : 'menu') : 'menu';
  return {
    state,
    phase,
    best: Math.max(storedBest, saved?.score ?? 0),
    storedBest,
    hasSaved: saved !== null,
  };
}

/* ---------- component ---------- */

export function Tetris({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const [initial] = useState(loadInitial);
  const [state, setState] = useState<GameState>(initial.state);
  const [phase, setPhase] = useState<Phase>(initial.phase);
  const [best, setBest] = useState(initial.best);

  const stateRef = useRef(state);
  const phaseRef = useRef(phase);
  const activeRef = useRef(active);
  const bestRef = useRef(best);
  const startedRef = useRef(false);
  const onGameOverRef = useRef(onGameOver);
  const tickRef = useRef<() => void>(() => {});
  const prevActiveRef = useRef(active);

  phaseRef.current = phase;
  activeRef.current = active;
  onGameOverRef.current = onGameOver;

  // A restored run may hold the best score under its own key.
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

  const commit = (next: GameState) => {
    stateRef.current = next;
    setState(next);
    saveToyState(STORAGE_ID, toSaved(next));
    updateBest(next.score);
  };

  const finishOver = (overState: GameState) => {
    stateRef.current = overState;
    setState(overState);
    saveToyState(STORAGE_ID, toSaved(overState));
    updateBest(overState.score);
    startedRef.current = false;
    phaseRef.current = 'over';
    setPhase('over');
    onGameOverRef.current?.(overState.score, {
      lines: overState.lines,
      level: overState.level,
    });
  };

  const resolveLock = (outcome: LockOutcome) => {
    if (outcome.over) finishOver(outcome.state);
    else commit(outcome.state);
  };

  const canPlay = () =>
    activeRef.current &&
    phaseRef.current === 'playing' &&
    stateRef.current.status === 'playing';

  const move = (dx: number) => {
    if (!canPlay()) return;
    const cur = stateRef.current;
    const moved = tryMove(cur, dx, 0);
    if (moved) commit(moved);
  };

  const rotate = (dir: 1 | -1) => {
    if (!canPlay()) return;
    const cur = stateRef.current;
    const rotated = tryRotate(cur, dir);
    if (rotated) commit(rotated);
  };

  const softDrop = () => {
    if (!canPlay()) return;
    const cur = stateRef.current;
    const moved = tryMove(cur, 0, 1);
    if (moved) commit({ ...moved, score: moved.score + 1 });
    else resolveLock(lockPiece(cur));
  };

  const hardDrop = () => {
    if (!canPlay()) return;
    const cur = stateRef.current;
    const dist = dropDistance(cur.board, cur.piece);
    const dropped: GameState = {
      ...cur,
      piece: { ...cur.piece, y: cur.piece.y + dist },
      score: cur.score + dist * 2,
    };
    resolveLock(lockPiece(dropped));
  };

  const tick = () => {
    if (!canPlay()) return;
    const cur = stateRef.current;
    const moved = tryMove(cur, 0, 1);
    if (moved) commit(moved);
    else resolveLock(lockPiece(cur));
  };
  tickRef.current = tick;

  const startNew = () => {
    if (!activeRef.current) return;
    startedRef.current = true;
    commit(createRun());
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  const continueRun = () => {
    if (!activeRef.current) return;
    startedRef.current = true;
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  // Gravity only runs while the card is active and a run is live.
  useEffect(() => {
    if (!active || phase !== 'playing') return undefined;
    const id = window.setInterval(() => tickRef.current(), gravityMs(state.level));
    return () => window.clearInterval(id);
  }, [active, phase, state.level]);

  // Keyboard controls. Re-bound after each render so handlers stay fresh.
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

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      let action: (() => void) | null = null;
      let allowRepeat = true;
      if (key === 'ArrowLeft') action = () => move(-1);
      else if (key === 'ArrowRight') action = () => move(1);
      else if (key === 'ArrowDown') action = softDrop;
      else if (key === 'ArrowUp' || key === 'x' || e.code === 'KeyX') {
        action = () => rotate(1);
        allowRepeat = false;
      } else if (key === 'z' || e.code === 'KeyZ') {
        action = () => rotate(-1);
        allowRepeat = false;
      } else if (e.code === 'Space' || key === ' ') {
        action = hardDrop;
        allowRepeat = false;
      }

      if (!action) return;
      e.preventDefault();
      if (e.repeat && !allowRepeat) return;
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Persist when the card slides out of view while a run is in progress.
  useEffect(() => {
    if (prevActiveRef.current && !active && startedRef.current) {
      saveToyState(STORAGE_ID, toSaved(stateRef.current));
    }
    prevActiveRef.current = active;
  }, [active]);

  // Persist on unmount so Continue picks the run back up.
  useEffect(
    () => () => {
      if (startedRef.current) saveToyState(STORAGE_ID, toSaved(stateRef.current));
    },
    [],
  );

  const view = useMemo(() => {
    const cells: { value: number; active: boolean; ghost: boolean }[] = state.board.map((value) => ({
      value,
      active: false,
      ghost: false,
    }));
    if (phase !== 'over') {
      const shape = shapeOf(state.piece);
      if (phase === 'playing') {
        const dist = dropDistance(state.board, state.piece);
        if (dist > 0) {
          for (const [cx, cy] of shape) {
            const x = state.piece.x + cx;
            const y = state.piece.y + cy + dist;
            if (x >= 0 && x < COLS && y >= 0 && y < ROWS && state.board[y * COLS + x] === 0) {
              cells[y * COLS + x] = { value: state.piece.id, active: false, ghost: true };
            }
          }
        }
      }
      for (const [cx, cy] of shape) {
        const x = state.piece.x + cx;
        const y = state.piece.y + cy;
        if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
          cells[y * COLS + x] = { value: state.piece.id, active: true, ghost: false };
        }
      }
    }
    return cells;
  }, [state, phase]);

  const t = {
    name: lang === 'zh' ? '俄罗斯方块' : lang === 'yue' ? '俄羅斯方塊' : 'Tetris',
    tagline:
      lang === 'zh'
        ? '堆叠方块，填满整行。'
        : lang === 'yue'
          ? '堆疊方塊，填滿成行。'
          : 'Stack the falling blocks and clear full lines.',
    controls:
      lang === 'zh'
        ? '方向键移动 · ↑/X 旋转 · Z 反转 · 空格 瞬降'
        : lang === 'yue'
          ? '方向鍵移動 · ↑/X 旋轉 · Z 反轉 · 空白鍵 瞬降'
          : 'Arrows move · ↑/X rotate · Z turn back · Space hard drop',
    lines: lang === 'zh' ? '行数' : lang === 'yue' ? '行數' : 'Lines',
    level: lang === 'zh' ? '等级' : lang === 'yue' ? '等級' : 'Level',
    next: lang === 'zh' ? '下一个' : lang === 'yue' ? '下一個' : 'Next',
    drop: lang === 'zh' ? '落底' : lang === 'yue' ? '落底' : 'Drop',
    left: lang === 'zh' ? '向左移' : lang === 'yue' ? '向左移' : 'Move left',
    right: lang === 'zh' ? '向右移' : lang === 'yue' ? '向右移' : 'Move right',
    rotateCcw:
      lang === 'zh' ? '逆时针旋转' : lang === 'yue' ? '逆時針旋轉' : 'Rotate counter-clockwise',
    rotateCw: lang === 'zh' ? '顺时针旋转' : lang === 'yue' ? '順時針旋轉' : 'Rotate clockwise',
    softDrop: lang === 'zh' ? '缓慢下落' : lang === 'yue' ? '慢慢落下' : 'Soft drop',
    hardDrop: lang === 'zh' ? '直接落下' : lang === 'yue' ? '即刻落下' : 'Hard drop',
    controlsLabel: lang === 'zh' ? '操作' : lang === 'yue' ? '操作' : 'Controls',
    boardLabel:
      lang === 'zh' ? '俄罗斯方块棋盘' : lang === 'yue' ? '俄羅斯方塊棋盤' : 'Tetris board',
  };

  const padDisabled = !active || phase !== 'playing';
  const preview = PREVIEWS[state.next];

  return (
    <div className={`toy-game toy-tetris${active ? '' : ' is-inactive'}`}>
      <div className="tt-shell">
        <div className="tt-playfield">
          <div
            className="tt-board"
            role="img"
            aria-label={t.boardLabel}
            onContextMenu={(e) => e.preventDefault()}
          >
            {view.map((cell, i) => {
              const cls = ['tt-cell'];
              if (cell.ghost) {
                cls.push('is-ghost', `tt-c${cell.value}`);
              } else if (cell.value > 0) {
                cls.push('is-filled', `tt-c${cell.value}`);
                if (cell.active) cls.push('is-active');
              }
              return <div key={i} className={cls.join(' ')} />;
            })}
          </div>

          {phase === 'menu' && (
            <div className="tt-overlay">
              <div className="tt-panel" role="group" aria-label={t.name}>
                <div className="tt-mark" aria-hidden="true">
                  Tetris
                </div>
                <div className="tt-panel-sub">{t.tagline}</div>
                <div className="tt-panel-hint">{t.controls}</div>
                <button
                  type="button"
                  className="tt-primary"
                  disabled={!active}
                  onClick={initial.hasSaved ? continueRun : startNew}
                >
                  {!active ? s.slide : initial.hasSaved ? s.continue : s.start}
                </button>
                {initial.hasSaved && (
                  <button
                    type="button"
                    className="tt-ghost"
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
            <div className="tt-overlay">
              <div className="tt-panel" role="group" aria-label={s.gameOver}>
                <div className="tt-eyebrow">{t.name}</div>
                <div className="tt-panel-title">{s.gameOver}</div>
                <div className="tt-score-big">
                  <span className="tt-score-label">{s.score}</span>
                  <span className="tt-score-num">{state.score}</span>
                </div>
                <div className="tt-result">
                  <div className="tt-result-item">
                    <span className="tt-result-label">{t.lines}</span>
                    <span className="tt-result-value">{state.lines}</span>
                  </div>
                  <div className="tt-result-item">
                    <span className="tt-result-label">{t.level}</span>
                    <span className="tt-result-value">{state.level}</span>
                  </div>
                  <div className="tt-result-item">
                    <span className="tt-result-label">{s.best}</span>
                    <span className="tt-result-value">{best}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="tt-primary"
                  disabled={!active}
                  onClick={startNew}
                >
                  {active ? s.playAgain : s.slide}
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="tt-side">
          <div className="tt-hud">
            <div className="tt-stats">
              <div className="tt-stat tt-stat-score">
                <span className="tt-stat-label">{s.score}</span>
                <span className="tt-stat-value">{state.score}</span>
              </div>
              <div className="tt-stat tt-stat-best">
                <span className="tt-stat-label">{s.best}</span>
                <span className="tt-stat-value">{best}</span>
              </div>
              <div className="tt-stat tt-stat-lines">
                <span className="tt-stat-label">{t.lines}</span>
                <span className="tt-stat-value">{state.lines}</span>
              </div>
              <div className="tt-stat tt-stat-level">
                <span className="tt-stat-label">{t.level}</span>
                <span className="tt-stat-value">{state.level}</span>
              </div>
            </div>

            <div className="tt-next">
              <span className="tt-next-label">{t.next}</span>
              <div className="tt-next-grid" aria-hidden="true">
                {preview.map((on, i) => (
                  <span
                    key={i}
                    className={`tt-mini-cell${on ? ` is-on tt-c${state.next}` : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="tt-pad" role="group" aria-label={t.controlsLabel}>
            <button
              type="button"
              className="tt-btn tt-btn-rccw"
              aria-label={t.rotateCcw}
              title={t.rotateCcw}
              disabled={padDisabled}
              onClick={() => rotate(-1)}
            >
              <RotateCcw size="1em" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tt-btn tt-btn-rcw"
              aria-label={t.rotateCw}
              title={t.rotateCw}
              disabled={padDisabled}
              onClick={() => rotate(1)}
            >
              <RotateCw size="1em" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tt-btn tt-btn-drop"
              aria-label={t.hardDrop}
              title={t.hardDrop}
              disabled={padDisabled}
              onClick={hardDrop}
            >
              <ArrowDownToLine size="1em" aria-hidden="true" />
              <span className="tt-btn-text">{t.drop}</span>
            </button>
            <button
              type="button"
              className="tt-btn tt-btn-left"
              aria-label={t.left}
              title={t.left}
              disabled={padDisabled}
              onClick={() => move(-1)}
            >
              <ArrowLeft size="1em" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tt-btn tt-btn-down"
              aria-label={t.softDrop}
              title={t.softDrop}
              disabled={padDisabled}
              onClick={softDrop}
            >
              <ArrowDown size="1em" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tt-btn tt-btn-right"
              aria-label={t.right}
              title={t.right}
              disabled={padDisabled}
              onClick={() => move(1)}
            >
              <ArrowRight size="1em" aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>

      {!active && (
        <div className="tt-inactive" aria-hidden="true">
          <span className="tt-inactive-pill">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
