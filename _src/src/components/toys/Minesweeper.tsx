import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bomb, Clock, Flag, Play, RotateCcw, Trophy, X } from 'lucide-react';
import { clearToyState, loadToyState, saveToyState } from './storage';
import { useToyText } from './text';
import type { ToyProps } from './types';
import './Minesweeper.css';

type DifficultyId = 'easy' | 'medium' | 'hard';
type Phase = 'menu' | 'playing' | 'won' | 'lost';
type RunStatus = 'playing' | 'won' | 'lost';

const DIFFICULTIES: Record<DifficultyId, { size: number; mines: number; base: number }> = {
  easy: { size: 9, mines: 10, base: 1000 },
  medium: { size: 12, mines: 24, base: 1600 },
  hard: { size: 16, mines: 40, base: 2600 },
};
const DIFFICULTY_IDS: DifficultyId[] = ['easy', 'medium', 'hard'];
const STORAGE_ID = 'minesweeper';
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE = 10;

interface SavedMinesweeper {
  v: 2;
  difficulty: DifficultyId;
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
  difficulty: DifficultyId;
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

const cfgFor = (difficulty: DifficultyId) => DIFFICULTIES[difficulty];

function neighborsOf(index: number, size: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const list: number[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) list.push(nr * size + nc);
    }
  }
  return list;
}

function makeAdjacency(size: number, mines: number[]): number[] {
  const adj = new Array<number>(size * size).fill(0);
  for (const mine of mines) {
    for (const n of neighborsOf(mine, size)) adj[n] += 1;
  }
  return adj;
}

function emptyBoard(difficulty: DifficultyId): BoardState {
  return {
    difficulty,
    status: 'playing',
    started: false,
    mines: [],
    revealed: [],
    flagged: [],
    exploded: null,
    score: 0,
  };
}

/** Pick mines while keeping the first clicked cell and its neighbours safe. */
function generateMines(safeIndex: number, size: number, mines: number): number[] {
  const blocked = new Set<number>([safeIndex, ...neighborsOf(safeIndex, size)]);
  let pool: number[] = [];
  for (let i = 0; i < size * size; i += 1) if (!blocked.has(i)) pool.push(i);
  if (pool.length < mines) {
    // Very dense boards: fall back to only protecting the clicked cell.
    pool = [];
    for (let i = 0; i < size * size; i += 1) if (i !== safeIndex) pool.push(i);
  }
  for (let i = 0; i < mines; i += 1) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, mines).sort((a, b) => a - b);
}

function parseSaved(raw: unknown): SavedMinesweeper | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const legacy = o.v === 1;
  if (o.v !== 1 && o.v !== 2) return null;
  const difficulty: DifficultyId = legacy
    ? 'easy'
    : DIFFICULTY_IDS.includes(o.difficulty as DifficultyId)
      ? (o.difficulty as DifficultyId)
      : 'easy';
  const cfg = cfgFor(difficulty);
  const cells = cfg.size * cfg.size;
  if (o.status !== 'playing' && o.status !== 'won' && o.status !== 'lost') return null;
  if (typeof o.started !== 'boolean') return null;
  const validIndex = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < cells;
  if (!Array.isArray(o.mines) || !o.mines.every(validIndex)) return null;
  if (!Array.isArray(o.revealed) || !o.revealed.every(validIndex)) return null;
  if (!Array.isArray(o.flagged) || !o.flagged.every(validIndex)) return null;
  const mines = Array.from(new Set(o.mines));
  const revealed = Array.from(new Set(o.revealed));
  const flagged = Array.from(new Set(o.flagged));
  if (revealed.some((i) => flagged.includes(i))) return null;
  if (mines.length === 0) {
    if (o.status !== 'playing' || o.started || revealed.length > 0) return null;
  } else if (mines.length !== cfg.mines) return null;
  const elapsedMs =
    typeof o.elapsedMs === 'number' && Number.isFinite(o.elapsedMs) && o.elapsedMs >= 0
      ? o.elapsedMs
      : 0;
  const score = typeof o.score === 'number' && Number.isFinite(o.score) && o.score >= 0 ? o.score : 0;
  const exploded = o.status === 'lost' && validIndex(o.exploded) ? o.exploded : null;
  return {
    v: 2,
    difficulty,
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
    v: 2,
    difficulty: board.difficulty,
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
  if (!saved) return { board: emptyBoard('easy'), phase: 'menu', hasSaved: false, elapsedMs: 0 };
  const cfg = cfgFor(saved.difficulty);
  const board: BoardState = {
    difficulty: saved.difficulty,
    status: saved.status,
    started: saved.started,
    mines: saved.mines,
    revealed: saved.revealed,
    flagged: saved.flagged,
    exploded: saved.exploded,
    score: saved.score,
  };
  // A saved winning/losing board should show its finished panel.
  const phase: Phase = saved.status === 'won' ? 'won' : saved.status === 'lost' ? 'lost' : 'menu';
  if (cfg.mines !== saved.mines.length && saved.mines.length > 0) {
    return { board: emptyBoard(saved.difficulty), phase: 'menu', hasSaved: false, elapsedMs: 0 };
  }
  return { board, phase, hasSaved: true, elapsedMs: saved.elapsedMs };
}

export function Minesweeper({ active, onGameOver }: ToyProps) {
  const { lang, s } = useToyText();
  const [initial] = useState(loadInitial);
  const [board, setBoard] = useState<BoardState>(initial.board);
  const [phase, setPhase] = useState<Phase>(initial.phase);
  const [hasSaved, setHasSaved] = useState(initial.hasSaved);
  const [difficulty, setDifficulty] = useState<DifficultyId>(initial.board.difficulty);
  const [flagMode, setFlagMode] = useState(false);
  const [displayMs, setDisplayMs] = useState(initial.elapsedMs);

  const boardRef = useRef(board);
  const phaseRef = useRef(phase);
  const activeRef = useRef(active);
  activeRef.current = active;
  phaseRef.current = phase;

  const elapsedRef = useRef(initial.elapsedMs);
  const tickStartRef = useRef<number | null>(null);
  const pressRef = useRef<PressState | null>(null);

  const cfg = cfgFor(board.difficulty);
  const cellsTotal = cfg.size * cfg.size;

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
    const nextPhase: Phase = next.status === 'won' ? 'won' : 'lost';
    boardRef.current = next;
    phaseRef.current = nextPhase;
    setBoard(next);
    setDisplayMs(elapsedMs);
    setPhase(nextPhase);
    saveToyState(STORAGE_ID, toSaved(next, elapsedMs));
    onGameOver?.(next.score, {
      result: next.status === 'won' ? 'win' : 'lose',
      seconds: Math.floor(elapsedMs / 1000),
      difficulty: next.difficulty,
    });
  };

  const clearPress = useCallback(() => {
    const press = pressRef.current;
    if (press) {
      window.clearTimeout(press.timer);
      pressRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!active || phase !== 'playing' || !board.started || board.status !== 'playing') return undefined;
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
    const { size, mines: mineCount, base } = cfgFor(cur.difficulty);
    let mines = cur.mines;
    let started = cur.started;
    if (!started) {
      mines = generateMines(index, size, mineCount);
      started = true;
      elapsedRef.current = 0;
      tickStartRef.current = null;
      setDisplayMs(0);
    }
    const mineSet = new Set(mines);
    if (mineSet.has(index)) {
      stopClock();
      finishRun(
        { ...cur, status: 'lost', started, mines, exploded: index, score: 0 },
        elapsedRef.current,
      );
      return;
    }
    const adj = makeAdjacency(size, mines);
    const revealedSet = new Set(cur.revealed);
    const flaggedSet = new Set(cur.flagged);
    const stack: number[] = [index];
    revealedSet.add(index);
    while (stack.length > 0) {
      const cell = stack.pop() as number;
      if (mineSet.has(cell)) continue;
      if (adj[cell] === 0) {
        for (const n of neighborsOf(cell, size)) {
          if (!revealedSet.has(n) && !flaggedSet.has(n)) {
            revealedSet.add(n);
            stack.push(n);
          }
        }
      }
    }
    const revealed = Array.from(revealedSet);
    if (revealed.length === size * size - mineCount) {
      stopClock();
      const totalMs = elapsedRef.current;
      const seconds = Math.floor(totalMs / 1000);
      let flaggedMines = 0;
      for (const f of cur.flagged) if (mineSet.has(f)) flaggedMines += 1;
      const score = Math.max(0, base - seconds * 2) + flaggedMines * 5;
      finishRun({ ...cur, status: 'won', started, mines, revealed, exploded: null, score }, totalMs);
      return;
    }
    // Start the clock only after a safe first click; the first click itself can
    // reveal a large flood-fill region, so start it once we know the game lives.
    if (!cur.started) startClock();
    commit(
      { ...cur, status: 'playing', started, mines, revealed, exploded: null, score: 0 },
      cur.started ? readElapsed() : 0,
    );
  };

  const toggleFlagAt = (index: number) => {
    if (!activeRef.current || phaseRef.current !== 'playing') return;
    const cur = boardRef.current;
    if (cur.status !== 'playing' || cur.revealed.includes(index)) return;
    const has = cur.flagged.includes(index);
    if (!has && cur.flagged.length >= cfgFor(cur.difficulty).mines) return;
    const flagged = has ? cur.flagged.filter((i) => i !== index) : [...cur.flagged, index];
    const elapsed = cur.started ? readElapsed() : elapsedRef.current;
    commit({ ...cur, flagged }, elapsed);
  };

  const startFresh = (goPlaying: boolean, nextDifficulty: DifficultyId = difficulty) => {
    if (!activeRef.current) return;
    clearPress();
    tickStartRef.current = null;
    elapsedRef.current = 0;
    const fresh = emptyBoard(nextDifficulty);
    boardRef.current = fresh;
    phaseRef.current = goPlaying ? 'playing' : 'menu';
    setBoard(fresh);
    setDifficulty(nextDifficulty);
    setHasSaved(false);
    setDisplayMs(0);
    setFlagMode(false);
    setPhase(goPlaying ? 'playing' : 'menu');
    clearToyState(STORAGE_ID);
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
    if (e.button !== 0 || pressRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture is best-effort
    }
    const pointerId = e.pointerId;
    const timer = window.setTimeout(() => {
      const press = pressRef.current;
      if (!press || press.id !== pointerId) return;
      press.fired = true;
      toggleFlagAt(press.index);
      try {
        if (typeof navigator.vibrate === 'function') navigator.vibrate(12);
      } catch {
        // ignore
      }
    }, LONG_PRESS_MS);
    pressRef.current = { id: pointerId, index, x: e.clientX, y: e.clientY, timer, fired: false };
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
  const adj = useMemo(() => makeAdjacency(cfg.size, board.mines), [board.mines, cfg.size]);
  const flaggedMines = useMemo(
    () => board.flagged.reduce((count, i) => count + (mineSet.has(i) ? 1 : 0), 0),
    [board.flagged, mineSet],
  );

  const finished = board.status === 'won' || board.status === 'lost';
  const won = board.status === 'won';
  const seconds = Math.floor(displayMs / 1000);
  const timeLabel = String(Math.min(999, seconds)).padStart(3, '0');
  const remaining = Math.max(0, cfg.mines - board.flagged.length);

  const cells: ReactNode[] = [];
  for (let i = 0; i < cellsTotal; i += 1) {
    const isRevealed = revealedSet.has(i);
    const isFlagged = flaggedSet.has(i);
    const isMine = mineSet.has(i);
    const showMine = board.status === 'lost' && isMine && !isFlagged;
    const wrongFlag = finished && isFlagged && !isMine;
    const exploded = board.status === 'lost' && board.exploded === i;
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
    const row = Math.floor(i / cfg.size) + 1;
    const col = (i % cfg.size) + 1;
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

  const diffLabels: Record<DifficultyId, string> =
    lang === 'zh'
      ? { easy: '简单 9×9', medium: '中等 12×12', hard: '困难 16×16' }
      : lang === 'yue'
        ? { easy: '簡單 9×9', medium: '中等 12×12', hard: '困難 16×16' }
        : { easy: 'Easy 9×9', medium: 'Medium 12×12', hard: 'Hard 16×16' };
  const t = {
    name: lang === 'zh' ? '扫雷' : lang === 'yue' ? '掃雷' : 'Minesweeper',
    tagline:
      `${cfg.size} × ${cfg.size} · ${cfg.mines} ` +
      (lang === 'zh' ? '颗雷' : lang === 'yue' ? '粒雷' : 'mines'),
    flagMode: lang === 'zh' ? '插旗模式' : lang === 'yue' ? '插旗模式' : 'Flag mode',
    flagOn: lang === 'zh' ? '插旗模式：开' : lang === 'yue' ? '插旗模式：開' : 'Flag mode: on',
    flagOff: lang === 'zh' ? '插旗模式：关' : lang === 'yue' ? '插旗模式：關' : 'Flag mode: off',
    winMeta: (sec: number) =>
      lang === 'zh' ? `用时 ${sec} 秒` : lang === 'yue' ? `用咗 ${sec} 秒` : `in ${sec}s`,
    loseMeta: lang === 'zh' ? '踩到地雷了' : lang === 'yue' ? '踩中地雷' : 'You hit a mine',
    flagCount: lang === 'zh' ? '命中雷数' : lang === 'yue' ? '中雷數' : 'Flagged mines',
  };
  const sameSavedDifficulty = hasSaved && board.difficulty === difficulty;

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
            data-size={cfg.size}
            style={{ ['--ms-size' as string]: cfg.size }}
            onContextMenu={(e) => e.preventDefault()}
          >
            {cells}
          </div>

          {phase === 'menu' && (
            <div className="ms-overlay">
              <div className="ms-panel" role="group" aria-label={t.name}>
                <div className="ms-panel-icon">
                  {hasSaved ? <Play size="1em" aria-hidden="true" /> : <Bomb size="1em" aria-hidden="true" />}
                </div>
                <div className="ms-panel-title">{t.name}</div>
                <div className="ms-diff" role="group" aria-label="Difficulty">
                  {DIFFICULTY_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`ms-diff__btn${difficulty === id ? ' is-active' : ''}`}
                      aria-pressed={difficulty === id}
                      onClick={() => setDifficulty(id)}
                    >
                      {diffLabels[id]}
                    </button>
                  ))}
                </div>
                <div className="ms-panel-sub">{t.tagline}</div>
                <button
                  type="button"
                  className="ms-primary"
                  disabled={!active}
                  onClick={sameSavedDifficulty ? continueRun : () => startFresh(true, difficulty)}
                >
                  {!active ? s.slide : sameSavedDifficulty ? s.continue : s.start}
                </button>
                {sameSavedDifficulty && (
                  <button
                    type="button"
                    className="ms-ghost"
                    disabled={!active}
                    onClick={() => startFresh(true, difficulty)}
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
                  {won ? <Trophy size="1em" aria-hidden="true" /> : <Bomb size="1em" aria-hidden="true" />}
                </div>
                <div className="ms-panel-eyebrow">{s.gameOver}</div>
                <div className="ms-panel-title">{won ? s.win : s.lose}</div>
                <div className="ms-panel-score">
                  <span className="ms-panel-score-label">{s.score}</span>
                  <span className="ms-panel-score-value">{board.score}</span>
                </div>
                <div className="ms-panel-meta">
                  <span>{t.winMeta(seconds)}</span>
                  <span className="ms-panel-meta-sep" aria-hidden="true">·</span>
                  <span>{won ? `${t.flagCount} ${flaggedMines}/${cfg.mines}` : t.loseMeta}</span>
                </div>
                <button
                  type="button"
                  className="ms-primary"
                  disabled={!active}
                  onClick={() => startFresh(true, board.difficulty)}
                >
                  {active ? s.playAgain : s.slide}
                </button>
                <button
                  type="button"
                  className="ms-ghost"
                  disabled={!active}
                  onClick={() => {
                    if (!activeRef.current) return;
                    clearPress();
                    tickStartRef.current = null;
                    elapsedRef.current = 0;
                    const fresh = emptyBoard(board.difficulty);
                    boardRef.current = fresh;
                    phaseRef.current = 'menu';
                    setBoard(fresh);
                    setDifficulty(board.difficulty);
                    setHasSaved(false);
                    setDisplayMs(0);
                    setPhase('menu');
                    clearToyState(STORAGE_ID);
                  }}
                >
                  {lang === 'zh' ? '更换难度' : lang === 'yue' ? '換難度' : 'Change difficulty'}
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
