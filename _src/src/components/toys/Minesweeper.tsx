import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react';
import { Bomb, Clock, Flag, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { clearToyState, loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Minesweeper.css';

const SIZE = 9;
const CELLS = SIZE * SIZE;
const MINES = 10;
const STORAGE_ID = 'minesweeper';
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;

type Phase = 'menu' | 'playing' | 'won' | 'lost';
type RunStatus = 'playing' | 'won' | 'lost';

interface SavedMinesweeper {
  v: 1;
  status: RunStatus;
  started: boolean;
  mines: number[];
  revealed: number[];
  flagged: number[];
  exploded: number | null;
  elapsedMs: number;
  score: number;
}

interface BoardState {
  status: RunStatus;
  started: boolean;
  mines: number[];
  revealed: number[];
  flagged: number[];
  exploded: number | null;
  score: number;
}

interface PressState {
  id: number;
  index: number;
  x: number;
  y: number;
  timer: number;
  fired: boolean;
}

const NEIGHBORS: number[][] = Array.from({ length: CELLS }, (_, i) => {
  const row = Math.floor(i / SIZE);
  const col = i % SIZE;
  const list: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) list.push(nr * SIZE + nc);
    }
  }
  return list;
});

function emptyBoard(): BoardState {
  return {
    status: 'playing',
    started: false,
    mines: [],
    revealed: [],
    flagged: [],
    exploded: null,
    score: 0,
  };
}

function computeAdjacency(mines: number[]): number[] {
  const adj = new Array<number>(CELLS).fill(0);
  for (const mine of mines) {
    for (const n of NEIGHBORS[mine]) adj[n] += 1;
  }
  return adj;
}

/** Pick MINES cells while keeping the clicked cell and its neighbours safe. */
function generateMines(safeIndex: number): number[] {
  const blocked = new Set<number>([safeIndex, ...NEIGHBORS[safeIndex]]);
  const pool: number[] = [];
  for (let i = 0; i < CELLS; i += 1) {
    if (!blocked.has(i)) pool.push(i);
  }
  for (let i = 0; i < MINES; i += 1) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, MINES).sort((a, b) => a - b);
}

function isCellIndex(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < CELLS
  );
}

function parseSaved(raw: unknown): SavedMinesweeper | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1) return null;
  if (o.status !== 'playing' && o.status !== 'won' && o.status !== 'lost') return null;
  if (typeof o.started !== 'boolean') return null;
  if (!Array.isArray(o.mines) || !o.mines.every(isCellIndex)) return null;
  if (!Array.isArray(o.revealed) || !o.revealed.every(isCellIndex)) return null;
  if (!Array.isArray(o.flagged) || !o.flagged.every(isCellIndex)) return null;

  const mines = Array.from(new Set(o.mines));
  const revealed = Array.from(new Set(o.revealed));
  const flagged = Array.from(new Set(o.flagged));

  if (revealed.some((i) => flagged.includes(i))) return null;
  if (mines.length === 0) {
    // Only a run that has not been revealed yet may have no mines.
    if (o.status !== 'playing' || o.started || revealed.length > 0) return null;
  } else if (mines.length !== MINES) {
    return null;
  }

  const elapsedMs =
    typeof o.elapsedMs === 'number' && Number.isFinite(o.elapsedMs) && o.elapsedMs >= 0
      ? o.elapsedMs
      : 0;
  const score =
    typeof o.score === 'number' && Number.isFinite(o.score) && o.score >= 0 ? o.score : 0;
  const exploded = o.status === 'lost' && isCellIndex(o.exploded) ? o.exploded : null;

  return {
    v: 1,
    status: o.status,
    started: o.started,
    mines,
    revealed,
    flagged,
    exploded,
    elapsedMs,
    score: o.status === 'playing' ? 0 : score,
  };
}

function toSaved(board: BoardState, elapsedMs: number): SavedMinesweeper {
  return {
    v: 1,
    status: board.status,
    started: board.started,
    mines: board.mines,
    revealed: board.revealed,
    flagged: board.flagged,
    exploded: board.exploded,
    elapsedMs: Math.max(0, Math.floor(elapsedMs)),
    score: board.score,
  };
}

function loadInitial(): { board: BoardState; phase: Phase; hasSaved: boolean; elapsedMs: number } {
  const saved = parseSaved(loadToyState<unknown>(STORAGE_ID, null));
  if (!saved) {
    return { board: emptyBoard(), phase: 'menu', hasSaved: false, elapsedMs: 0 };
  }
  const board: BoardState = {
    status: saved.status,
    started: saved.started,
    mines: saved.mines,
    revealed: saved.revealed,
    flagged: saved.flagged,
    exploded: saved.exploded,
    score: saved.score,
  };
  const phase: Phase = saved.status === 'won' ? 'won' : saved.status === 'lost' ? 'lost' : 'menu';
  return { board, phase, hasSaved: true, elapsedMs: saved.elapsedMs };
}

export function Minesweeper({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const [initial] = useState(loadInitial);
  const [board, setBoard] = useState<BoardState>(initial.board);
  const [phase, setPhase] = useState<Phase>(initial.phase);
  const [flagMode, setFlagMode] = useState(false);
  const [displayMs, setDisplayMs] = useState(initial.elapsedMs);

  const boardRef = useRef(board);
  const phaseRef = useRef(phase);
  const activeRef = useRef(active);
  activeRef.current = active;
  phaseRef.current = phase;

  // Timer: elapsedRef keeps finished time; tickStartRef is set only while the clock runs.
  const elapsedRef = useRef(initial.elapsedMs);
  const tickStartRef = useRef<number | null>(null);
  const pressRef = useRef<PressState | null>(null);

  const readElapsed = () => {
    if (tickStartRef.current != null) {
      const now = performance.now();
      elapsedRef.current += Math.max(0, now - tickStartRef.current);
      tickStartRef.current = now;
    }
    return elapsedRef.current;
  };

  const startClock = () => {
    if (tickStartRef.current == null) tickStartRef.current = performance.now();
  };

  const stopClock = () => {
    readElapsed();
    tickStartRef.current = null;
  };

  const commit = (next: BoardState, elapsedMs: number) => {
    boardRef.current = next;
    setBoard(next);
    setDisplayMs(elapsedMs);
    saveToyState(STORAGE_ID, toSaved(next, elapsedMs));
  };

  const finishRun = (next: BoardState, elapsedMs: number) => {
    boardRef.current = next;
    setBoard(next);
    setDisplayMs(elapsedMs);
    saveToyState(STORAGE_ID, toSaved(next, elapsedMs));
    const nextPhase: Phase = next.status === 'won' ? 'won' : 'lost';
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    const seconds = Math.floor(elapsedMs / 1000);
    onGameOver?.(next.score, {
      result: next.status === 'won' ? 'win' : 'lose',
      seconds,
    });
  };

  const clearPress = useCallback(() => {
    const press = pressRef.current;
    if (press) {
      window.clearTimeout(press.timer);
      pressRef.current = null;
    }
  }, []);

  // Tick only while the run is live, started and the card is active.
  useEffect(() => {
    if (!active || phase !== 'playing' || !board.started || board.status !== 'playing') {
      return undefined;
    }
    if (tickStartRef.current == null) tickStartRef.current = performance.now();
    setDisplayMs(elapsedRef.current);
    const id = window.setInterval(() => {
      if (tickStartRef.current != null) {
        const now = performance.now();
        elapsedRef.current += Math.max(0, now - tickStartRef.current);
        tickStartRef.current = now;
      }
      setDisplayMs(elapsedRef.current);
    }, 200);
    return () => {
      window.clearInterval(id);
      if (tickStartRef.current != null) {
        const now = performance.now();
        elapsedRef.current += Math.max(0, now - tickStartRef.current);
        tickStartRef.current = null;
        const current = boardRef.current;
        if (current.status === 'playing' && current.started) {
          saveToyState(STORAGE_ID, toSaved(current, elapsedRef.current));
          setDisplayMs(elapsedRef.current);
        }
      }
    };
  }, [active, phase, board.started, board.status]);

  useEffect(() => {
    if (!active) clearPress();
  }, [active, clearPress]);

  useEffect(() => clearPress, [clearPress]);

  const revealAt = (index: number) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing') return;
    if (cur.revealed.includes(index) || cur.flagged.includes(index)) return;

    let mines = cur.mines;
    let started = cur.started;

    if (!started) {
      mines = generateMines(index);
      started = true;
      elapsedRef.current = 0;
      tickStartRef.current = null;
      startClock();
      setDisplayMs(0);
    }

    const mineSet = new Set(mines);

    if (mineSet.has(index)) {
      stopClock();
      const next: BoardState = {
        status: 'lost',
        started,
        mines,
        revealed: cur.revealed,
        flagged: cur.flagged,
        exploded: index,
        score: 0,
      };
      finishRun(next, elapsedRef.current);
      return;
    }

    // Flood fill from the revealed cell; flags block auto-expansion.
    const adj = computeAdjacency(mines);
    const revealedSet = new Set(cur.revealed);
    const flaggedSet = new Set(cur.flagged);
    const stack: number[] = [index];
    revealedSet.add(index);
    const opened: number[] = [];
    while (stack.length > 0) {
      const cell = stack.pop() as number;
      if (mineSet.has(cell)) continue;
      opened.push(cell);
      if (adj[cell] === 0) {
        for (const n of NEIGHBORS[cell]) {
          if (!revealedSet.has(n) && !flaggedSet.has(n)) {
            revealedSet.add(n);
            stack.push(n);
          }
        }
      }
    }

    const revealed = [...cur.revealed, ...opened];
    if (revealed.length === CELLS - MINES) {
      stopClock();
      const totalMs = elapsedRef.current;
      const seconds = Math.floor(totalMs / 1000);
      let flaggedMines = 0;
      for (const f of cur.flagged) {
        if (mineSet.has(f)) flaggedMines += 1;
      }
      const score = Math.max(0, 1000 - seconds) + flaggedMines * 5;
      const next: BoardState = {
        status: 'won',
        started,
        mines,
        revealed,
        flagged: cur.flagged,
        exploded: null,
        score,
      };
      finishRun(next, totalMs);
      return;
    }

    const elapsed = readElapsed();
    const next: BoardState = {
      status: 'playing',
      started,
      mines,
      revealed,
      flagged: cur.flagged,
      exploded: null,
      score: 0,
    };
    commit(next, elapsed);
  };

  const toggleFlagAt = (index: number) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing' || cur.revealed.includes(index)) return;
    const has = cur.flagged.includes(index);
    if (!has && cur.flagged.length >= MINES) return;
    const flagged = has ? cur.flagged.filter((i) => i !== index) : [...cur.flagged, index];
    const elapsed = cur.started ? readElapsed() : elapsedRef.current;
    commit({ ...cur, flagged }, elapsed);
  };

  const startFresh = (goPlaying: boolean) => {
    if (!activeRef.current) return;
    clearPress();
    tickStartRef.current = null;
    elapsedRef.current = 0;
    const fresh = emptyBoard();
    boardRef.current = fresh;
    setBoard(fresh);
    setDisplayMs(0);
    setFlagMode(false);
    clearToyState(STORAGE_ID);
    const nextPhase: Phase = goPlaying ? 'playing' : 'menu';
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  };

  const continueRun = () => {
    if (!activeRef.current) return;
    clearPress();
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  const onCellPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        e.preventDefault();
        toggleFlagAt(index);
      } else if (e.button === 0) {
        if (flagMode) toggleFlagAt(index);
        else revealAt(index);
      }
      return;
    }
    // Touch / pen: tap reveals (or flags in flag mode); long press toggles a flag.
    if (e.button !== 0 || pressRef.current) return;
    e.preventDefault();
    const pointerId = e.pointerId;
    const timer = window.setTimeout(() => {
      const press = pressRef.current;
      if (!press || press.id !== pointerId) return;
      press.fired = true;
      toggleFlagAt(press.index);
      try {
        if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
      } catch {
        // vibration is a nice-to-have only
      }
    }, LONG_PRESS_MS);
    pressRef.current = {
      id: pointerId,
      index,
      x: e.clientX,
      y: e.clientY,
      timer,
      fired: false,
    };
  };

  const onCellPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const press = pressRef.current;
    if (!press || press.id !== e.pointerId || press.fired) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE) clearPress();
  };

  const onCellPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse') return;
    const press = pressRef.current;
    if (!press || press.id !== e.pointerId) return;
    window.clearTimeout(press.timer);
    pressRef.current = null;
    if (press.fired) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE * 1.4) return;
    if (flagMode) toggleFlagAt(press.index);
    else revealAt(press.index);
  };

  const onCellPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const press = pressRef.current;
    if (press && press.id === e.pointerId) clearPress();
  };

  const onCellKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (flagMode) toggleFlagAt(index);
      else revealAt(index);
    } else if (e.key === 'f' || e.key === 'F') {
      e.preventDefault();
      toggleFlagAt(index);
    }
  };

  const mineSet = useMemo(() => new Set(board.mines), [board.mines]);
  const revealedSet = useMemo(() => new Set(board.revealed), [board.revealed]);
  const flaggedSet = useMemo(() => new Set(board.flagged), [board.flagged]);
  const adj = useMemo(() => computeAdjacency(board.mines), [board.mines]);
  const flaggedMines = useMemo(
    () => board.flagged.reduce((count, i) => count + (mineSet.has(i) ? 1 : 0), 0),
    [board.flagged, mineSet],
  );

  const lost = board.status === 'lost';
  const finished = board.status === 'won' || board.status === 'lost';
  const won = board.status === 'won';
  const seconds = Math.floor(displayMs / 1000);
  const timeLabel = String(Math.min(999, seconds)).padStart(3, '0');
  const remaining = Math.max(0, MINES - board.flagged.length);

  const cells: ReactNode[] = [];
  for (let i = 0; i < CELLS; i += 1) {
    const isRevealed = revealedSet.has(i);
    const isFlagged = flaggedSet.has(i);
    const isMine = mineSet.has(i);
    const showMine = lost && isMine && !isFlagged;
    const wrongFlag = finished && isFlagged && !isMine;
    const exploded = lost && board.exploded === i;

    const cls = ['ms-cell'];
    if (isRevealed) cls.push('is-revealed');
    if (isFlagged) cls.push('is-flagged');
    if (showMine) cls.push('is-mine');
    if (exploded) cls.push('is-exploded');
    if (wrongFlag) cls.push('is-wrong');
    if (isRevealed && adj[i] > 0) cls.push(`ms-n${adj[i]}`);

    let content: ReactNode = null;
    if (showMine) content = <Bomb size="1em" aria-hidden="true" />;
    else if (isFlagged) content = <Flag size="1em" aria-hidden="true" />;
    else if (isRevealed && adj[i] > 0) content = <span className="ms-num">{adj[i]}</span>;

    const row = Math.floor(i / SIZE) + 1;
    const col = (i % SIZE) + 1;
    cells.push(
      <button
        key={i}
        type="button"
        className={cls.join(' ')}
        aria-label={`${row}-${col}${isFlagged ? ' flag' : ''}`}
        onPointerDown={(e) => onCellPointerDown(e, i)}
        onPointerMove={onCellPointerMove}
        onPointerUp={onCellPointerUp}
        onPointerCancel={onCellPointerCancel}
        onKeyDown={(e) => onCellKeyDown(e, i)}
      >
        {content}
        {wrongFlag && <X className="ms-wrong-mark" size="0.85em" aria-hidden="true" />}
      </button>,
    );
  }

  const t = {
    name: lang === 'zh' ? '扫雷' : lang === 'yue' ? '掃雷' : 'Minesweeper',
    tagline:
      lang === 'zh' ? '9 × 9 · 10 颗雷' : lang === 'yue' ? '9 × 9 · 10 粒雷' : '9 × 9 · 10 mines',
    flagMode: lang === 'zh' ? '插旗模式' : lang === 'yue' ? '插旗模式' : 'Flag mode',
    flagOn:
      lang === 'zh' ? '插旗模式：开' : lang === 'yue' ? '插旗模式：開' : 'Flag mode: on',
    flagOff:
      lang === 'zh' ? '插旗模式：关' : lang === 'yue' ? '插旗模式：關' : 'Flag mode: off',
    winMeta: (sec: number) =>
      lang === 'zh' ? `用时 ${sec} 秒` : lang === 'yue' ? `用咗 ${sec} 秒` : `in ${sec}s`,
    loseMeta:
      lang === 'zh' ? '踩到地雷了' : lang === 'yue' ? '踩中地雷喇' : 'You hit a mine',
    flagCount: lang === 'zh' ? '命中雷数' : lang === 'yue' ? '中雷數' : 'Flagged mines',
  };

  return (
    <div className={`toy-game toy-minesweeper${active ? '' : ' is-inactive'}`}>
      <div className="ms-shell">
        <header className="ms-head">
          <div className="ms-stats">
            <div className="ms-stat" title={s.mines}>
              <Flag size="1em" aria-hidden="true" />
              <span className="ms-stat-value">{remaining}</span>
            </div>
            <div className="ms-stat" title={s.time}>
              <Clock size="1em" aria-hidden="true" />
              <span className="ms-stat-value">{timeLabel}</span>
            </div>
          </div>
          <div className="ms-tools">
            <button
              type="button"
              className={`ms-tool ms-tool-flag${flagMode ? ' is-on' : ''}`}
              aria-label={t.flagMode}
              aria-pressed={flagMode}
              title={flagMode ? t.flagOn : t.flagOff}
              disabled={!active}
              onClick={() => setFlagMode((value) => !value)}
            >
              <Flag size="1em" aria-hidden="true" />
              <span className="ms-tool-dot" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ms-tool"
              aria-label={s.restart}
              title={s.restart}
              disabled={!active || phase === 'menu'}
              onClick={() => startFresh(true)}
            >
              <RotateCcw size="1em" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="ms-stage">
          <div
            className="ms-board"
            role="group"
            aria-label={t.name}
            onContextMenu={(e) => e.preventDefault()}
          >
            {cells}
          </div>

          {phase === 'menu' && (
            <div className="ms-overlay">
              <div className="ms-panel" role="group" aria-label={t.name}>
                <div className="ms-panel-icon">
                  {initial.hasSaved ? (
                    <Play size="1em" aria-hidden="true" />
                  ) : (
                    <Bomb size="1em" aria-hidden="true" />
                  )}
                </div>
                <div className="ms-panel-title">{t.name}</div>
                <div className="ms-panel-sub">{t.tagline}</div>
                <button
                  type="button"
                  className="ms-primary"
                  disabled={!active}
                  onClick={initial.hasSaved ? continueRun : () => startFresh(true)}
                >
                  {!active ? s.slide : initial.hasSaved ? s.continue : s.start}
                </button>
                {initial.hasSaved && (
                  <button
                    type="button"
                    className="ms-ghost"
                    disabled={!active}
                    onClick={() => startFresh(true)}
                  >
                    {s.newGame}
                  </button>
                )}
              </div>
            </div>
          )}

          {finished && (
            <div className="ms-overlay">
              <div className="ms-panel" role="group" aria-label={s.gameOver}>
                <div className={`ms-panel-icon${won ? ' is-win' : ' is-lose'}`}>
                  {won ? (
                    <Trophy size="1em" aria-hidden="true" />
                  ) : (
                    <Bomb size="1em" aria-hidden="true" />
                  )}
                </div>
                <div className="ms-panel-eyebrow">{s.gameOver}</div>
                <div className="ms-panel-title">{won ? s.win : s.lose}</div>
                <div className="ms-panel-score">
                  <span className="ms-panel-score-label">{s.score}</span>
                  <span className="ms-panel-score-value">{board.score}</span>
                </div>
                <div className="ms-panel-meta">
                  <span>{t.winMeta(seconds)}</span>
                  <span className="ms-panel-meta-sep" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    {won ? `${t.flagCount} ${flaggedMines}/${MINES}` : t.loseMeta}
                  </span>
                </div>
                <button
                  type="button"
                  className="ms-primary"
                  disabled={!active}
                  onClick={() => startFresh(true)}
                >
                  {active ? s.playAgain : s.slide}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {!active && (
        <div className="ms-inactive" aria-hidden="true">
          <span className="ms-inactive-pill">{s.slide}</span>
        </div>
      )}
    </div>
  );
}
