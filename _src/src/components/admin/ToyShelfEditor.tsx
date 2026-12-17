import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { GripVertical, RotateCcw } from 'lucide-react';
import { packShelf, SHELF_ROWS } from '@/components/toys/layout';
import { TOY_DESKTOP_SPANS } from '@/components/toys/spans';

const UNIT = 42;
const GAP = 8;
const STEP = UNIT + GAP;
const ROW_HEIGHT = UNIT * 2 + GAP;
const ROW_STEP = ROW_HEIGHT + GAP;

const LABELS: Record<string, string> = {
  minesweeper: 'Minesweeper',
  music: 'Music player',
  flappy: 'Flying Bird',
  game2048: '2048',
  piano: 'Piano',
  fireworks: 'Fireworks',
  beatpad: 'Beat Pad',
  guestbook: 'Guestbook',
  watermelon: 'Watermelon',
  planewar: 'Plane War',
  jump: 'Jump Jump',
  aim: 'Aim Trainer',
  tetris: 'Tetris',
};

interface ToyShelfEditorProps {
  order: string[];
  visible: Record<string, boolean>;
  onChange: (order: string[], visible: Record<string, boolean>) => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DragState {
  id: string;
  fromShelf: boolean;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  rects: Record<string, Rect & { left: number; top: number; width: number; height: number; cx: number; cy: number }>;
  baseVisible: string[];
}

export function ToyShelfEditor({ order, visible, onChange }: ToyShelfEditorProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<{
    id: string;
    fromShelf: boolean;
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
  } | null>(null);
  const [overTray, setOverTray] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const cleanOrder = useMemo(() => {
    const known = Object.keys(TOY_DESKTOP_SPANS);
    const kept = order.filter((id) => known.includes(id));
    for (const id of known) if (!kept.includes(id)) kept.push(id);
    return kept;
  }, [order]);

  const packed = useMemo(
    () => packShelf(cleanOrder, visible, TOY_DESKTOP_SPANS),
    [cleanOrder, visible],
  );
  const shelfIds = packed.placements.map((p) => p.id);
  const hiddenIds = cleanOrder.filter((id) => visible[id] === false);
  const canvasWidth = Math.max(1, packed.cols) * STEP - GAP;
  const canvasHeight = SHELF_ROWS * ROW_STEP - GAP;

  const reset = () => {
    const defaults = Object.keys(TOY_DESKTOP_SPANS);
    onChange(defaults, Object.fromEntries(defaults.map((id) => [id, true])));
  };

  const startDrag = (
    event: ReactPointerEvent<HTMLElement>,
    id: string,
    fromShelf: boolean,
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const tile = target.closest<HTMLElement>('[data-shelf-tile]');
    const rect = (tile ?? target).getBoundingClientRect();
    const rects: DragState['rects'] = {};
    if (canvasRef.current) {
      canvasRef.current
        .querySelectorAll<HTMLElement>('[data-shelf-tile]')
        .forEach((node) => {
          const tileId = node.dataset.shelfTile;
          if (!tileId) return;
          const box = node.getBoundingClientRect();
          rects[tileId] = {
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
            cx: box.left + box.width / 2,
            cy: box.top + box.height / 2,
            x: 0,
            y: 0,
            w: 0,
            h: 0,
          };
        });
    }
    const state: DragState = {
      id,
      fromShelf,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      rects,
      baseVisible: [...shelfIds],
    };
    dragRef.current = state;
    setDrag({
      id,
      fromShelf,
      x: event.clientX,
      y: event.clientY,
      offsetX: state.offsetX,
      offsetY: state.offsetY,
      width: rect.width,
      height: rect.height,
    });
    setHoverId(null);
    setOverTray(false);
  };

  const computeTarget = (
    clientX: number,
    clientY: number,
    stateOverride?: DragState | null,
  ) => {
    const state = stateOverride ?? dragRef.current;
    if (!state) return null;
    const trayRect = trayRef.current?.getBoundingClientRect();
    if (
      trayRect &&
      clientX >= trayRect.left &&
      clientX <= trayRect.right &&
      clientY >= trayRect.top &&
      clientY <= trayRect.bottom
    ) {
      return { tray: true as const, ids: state.baseVisible, near: null as string | null };
    }
    const others = state.baseVisible.filter((id) => id !== state.id);
    let near: string | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const id of others) {
      const rect = state.rects[id];
      if (!rect) continue;
      // Distance to the rectangle, not just its centre, so large tiles are easy targets.
      const dx = Math.max(rect.left - clientX, 0, clientX - (rect.left + rect.width));
      const dy = Math.max(rect.top - clientY, 0, clientY - (rect.top + rect.height));
      const dist = dx * dx + dy * dy;
      if (dist < best) {
        best = dist;
        near = id;
      }
    }
    if (!near) {
      const ids = state.fromShelf ? [...others, state.id] : [state.id, ...others];
      return { tray: false as const, ids, near: null };
    }
    const index = others.indexOf(near);
    const rect = state.rects[near];
    const insertIndex = clientX < rect.cx ? index : index + 1;
    const ids = [...others];
    ids.splice(insertIndex, 0, state.id);
    return { tray: false as const, ids, near };
  };

  const onMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = dragRef.current;
    if (!state) return;
    const x = event.clientX;
    const y = event.clientY;
    if (Math.abs(x - state.startX) > 4 || Math.abs(y - state.startY) > 4) state.moved = true;
    state.x = x;
    state.y = y;
    if (!state.moved) return;
    setDrag((current) =>
      current ? { ...current, x, y } : current,
    );
    const target = computeTarget(x, y);
    setOverTray(Boolean(target?.tray));
    setHoverId(target && !target.tray ? target.near : null);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const state = dragRef.current;
    if (!state) return;
    dragRef.current = null;
    setDrag(null);
    setOverTray(false);
    setHoverId(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    if (!state.moved) return;
    const target = computeTarget(event.clientX, event.clientY, state);
    if (!target) return;
    const nextVisible: Record<string, boolean> = {};
    for (const id of Object.keys(TOY_DESKTOP_SPANS)) nextVisible[id] = visible[id] !== false;
    let nextOrder = cleanOrder;
    if (target.tray) {
      if (!state.fromShelf) return;
      nextVisible[state.id] = false;
    } else {
      nextVisible[state.id] = true;
      const visibleIds = target.ids;
      const hidden = cleanOrder.filter((id) => nextVisible[id] === false);
      nextOrder = [...visibleIds, ...hidden];
    }
    onChange(nextOrder, nextVisible);
  };

  return (
    <div className="shelf-editor">
      <div className="shelf-editor__toolbar">
        <div>
          <strong>Drag tiles to rearrange.</strong>
          <span>Cards reflow to the next free slot automatically; drag one into the tray to hide it.</span>
        </div>
        <button type="button" className="admin-btn admin-btn--tiny admin-btn--ghost" onClick={reset}>
          <RotateCcw size={12} /> Reset shelf
        </button>
      </div>

      <div className="shelf-editor__viewport">
        <div className="shelf-editor__canvas-wrap" style={{ width: canvasWidth, height: canvasHeight }}>
          <div
            ref={canvasRef}
            className="shelf-editor__canvas"
            style={{
              width: canvasWidth,
              height: canvasHeight,
              gridTemplateColumns: `repeat(${Math.max(1, packed.cols)}, ${UNIT}px)`,
              gridTemplateRows: `repeat(${SHELF_ROWS}, ${ROW_HEIGHT}px)`,
            }}
          >
            {packed.placements.map((placement) => {
              const id = placement.id;
              const isDragging = drag?.id === id;
              const isNear = hoverId === id;
              return (
                <div
                  key={id}
                  data-shelf-tile={id}
                  className={`shelf-tile${isDragging ? ' is-dragging' : ''}${isNear ? ' is-near' : ''}${
                    placement.w >= 5 ? ' is-wide' : placement.w >= 4 ? ' is-mid' : ''
                  }`}
                  style={{
                    gridColumn: `${placement.x + 1} / span ${placement.w}`,
                    gridRow: `${placement.y + 1} / span ${placement.h}`,
                  }}
                  onPointerDown={(event) => startDrag(event, id, true)}
                  onPointerMove={onMove}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                >
                  <GripVertical size={11} aria-hidden="true" />
                  <span className="shelf-tile__name">{LABELS[id] ?? id}</span>
                  <span className="shelf-tile__span mono">{placement.w}×{placement.h}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div
        ref={trayRef}
        className={`shelf-editor__tray${overTray ? ' is-over' : ''}`}
      >
        <div className="shelf-editor__tray-head">
          <strong>Off the shelf</strong>
          <span>Hidden components wait here. Drag a chip back onto the grid to show it again.</span>
        </div>
        <div className="shelf-editor__tray-items">
          {hiddenIds.length === 0 && (
            <span className="shelf-editor__tray-empty mono">Everything is on the shelf.</span>
          )}
          {hiddenIds.map((id) => (
            <div
              key={id}
              className="shelf-chip"
              onPointerDown={(event) => startDrag(event, id, false)}
              onPointerMove={onMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
            >
              <GripVertical size={11} aria-hidden="true" />
              {LABELS[id] ?? id}
            </div>
          ))}
        </div>
      </div>

      {drag && (
        <div
          className="shelf-ghost"
          style={{
            left: drag.x - drag.offsetX,
            top: drag.y - drag.offsetY,
            width: drag.width,
            height: drag.height,
          } as CSSProperties}
        >
          <GripVertical size={12} aria-hidden="true" />
          <span>{LABELS[drag.id] ?? drag.id}</span>
        </div>
      )}
    </div>
  );
}
