import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSiteConfig } from '@/lib/site-config';
import { useI18n } from '@/i18n';
import { ToyCard } from './ToyCard';
import { LeaderboardModal } from './LeaderboardModal';
import { useToyDefinitions } from './definitions';
import { useToyText } from './text';

interface ModalState {
  game: string;
  score?: { value: number; extra?: Record<string, unknown> } | null;
}

const GAP = 18;

export function ToyDrawer() {
  const { config } = useSiteConfig();
  const { lang } = useI18n();
  const { s } = useToyText();
  const definitions = useToyDefinitions(lang);
  const scrollRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; active: boolean }>({
    x: 0,
    left: 0,
    active: false,
  });
  const [setWidth, setSetWidth] = useState(0);
  const [viewWidth, setViewWidth] = useState(0);
  const [modal, setModal] = useState<ModalState | null>(null);

  const visible = useMemo(() => {
    const order = config.toys?.order ?? [];
    const map = config.toys?.visible ?? {};
    const ids = order.filter((id) => definitions[id] && map[id] !== false);
    if (ids.length) return ids;
    return Object.keys(definitions);
  }, [config.toys, definitions]);

  const columns = useMemo(() => {
    const cols: string[][] = [];
    for (let i = 0; i < visible.length; i += 2) cols.push(visible.slice(i, i + 2));
    return cols;
  }, [visible]);

  // Enough cloned sets to cover the viewport plus one set on either side for
  // the wrap-around jump, whatever the current card size is.
  const copies = useMemo(() => {
    if (!setWidth || !viewWidth) return 3;
    return Math.max(3, Math.ceil((viewWidth + GAP) / setWidth) + 2);
  }, [setWidth, viewWidth]);

  useEffect(() => {
    const el = setRef.current;
    const scroller = scrollRef.current;
    if (!el || !scroller) return;
    const measure = () => {
      setSetWidth(el.getBoundingClientRect().width + GAP);
      setViewWidth(scroller.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [columns.length, copies]);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !setWidth) return;
    if (scroller.scrollLeft !== setWidth) scroller.scrollLeft = setWidth;
  }, [setWidth, viewWidth, copies]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !setWidth) return;
    if (el.scrollLeft <= 1) {
      el.scrollLeft += setWidth;
    } else if (el.scrollLeft >= setWidth * 2) {
      el.scrollLeft -= setWidth;
    }
  }, [setWidth]);

  const nudge = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const col = el.querySelector<HTMLElement>('.toy-drawer__column');
    const step = (col?.offsetWidth ?? 360) + GAP;
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
    window.setTimeout(onScroll, 360);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    scrollRef.current?.classList.remove('is-dragging');
    try {
      scrollRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (
      target.closest(
        '.toy-drawer-card.is-active .toy-drawer-card__body, button, input, textarea, select, a',
      )
    ) {
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    drag.current = { x: event.clientX, left: el.scrollLeft, active: true };
    el.setPointerCapture(event.pointerId);
    el.classList.add('is-dragging');
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active || !scrollRef.current) return;
    const dx = event.clientX - drag.current.x;
    scrollRef.current.scrollLeft = drag.current.left - dx;
  };

  const renderSet = (setIndex: number) => (
    <div className="toy-drawer__set" key={setIndex} ref={setIndex === 1 ? setRef : undefined}>
      {columns.map((column, columnIndex) => (
        <div className="toy-drawer__column" key={`${setIndex}-${columnIndex}`}>
          {column.map((id) => (
            <ToyCard
              key={`${setIndex}-${id}`}
              definition={definitions[id]}
              onGameOver={(value, extra) => setModal({ game: id, score: { value, extra } })}
              onOpenLeaderboard={definitions[id].kind === 'game' ? (game) => setModal({ game }) : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="toy-drawer-wrap">
      <button type="button" className="toy-drawer__nav toy-drawer__nav--prev" onClick={() => nudge(-1)} aria-label="Previous toys">
        <ChevronLeft size={20} />
      </button>
      <div
        className="toy-drawer"
        ref={scrollRef}
        onScroll={onScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        tabIndex={0}
        aria-label="Toys"
      >
        <div className="toy-drawer__track">
          {Array.from({ length: copies }, (_, index) => renderSet(index))}
        </div>
      </div>
      <button type="button" className="toy-drawer__nav toy-drawer__nav--next" onClick={() => nudge(1)} aria-label="Next toys">
        <ChevronRight size={20} />
      </button>

      {modal && (
        <LeaderboardModal
          game={modal.game}
          gameTitle={definitions[modal.game]?.title ?? modal.game}
          pendingScore={modal.score}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
