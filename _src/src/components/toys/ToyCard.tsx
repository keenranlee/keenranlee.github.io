import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Trophy } from 'lucide-react';
import type { ToyDefinition, ToyProps } from './types';
import type { ShelfPlacement } from './layout';
import { useToyText } from './text';
import { LeaderboardModal } from './LeaderboardModal';

interface ToyCardProps {
  definition: ToyDefinition;
  placement: ShelfPlacement;
}

export function ToyCard({ definition, placement }: ToyCardProps) {
  const { s } = useToyText();
  const cardRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [board, setBoard] = useState<{
    score?: { value: number; extra?: Record<string, unknown> } | null;
  } | null>(null);

  useEffect(() => {
    const node = cardRef.current;
    if (!node) return;
    // The viewport root accounts for both the horizontal drawer scroller and
    // the vertical page, so a card pauses as soon as it is clipped anywhere.
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const ratio = entry?.intersectionRatio ?? 0;
        setActive(Boolean(entry?.isIntersecting && ratio >= 0.999));
      },
      { threshold: [0, 0.5, 0.9, 0.97, 0.985, 0.995, 0.999, 1] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const handleGameOver: ToyProps['onGameOver'] = (score, extra) => {
    setBoard({ score: { value: score, extra } });
  };

  const style = {
    gridColumn: `${placement.x + 1} / span ${placement.w}`,
    gridRow: `${placement.y + 1} / span ${placement.h}`,
  } as CSSProperties;

  return (
    <article
      ref={cardRef}
      className={`toy-drawer-card${active ? ' is-active' : ''}`}
      data-toy={definition.id}
      style={style}
    >
      <header className="toy-drawer-card__head">
        <span className="toy-drawer-card__icon" aria-hidden="true">{definition.icon}</span>
        <div className="toy-drawer-card__title">
          <strong>{definition.title}</strong>
          <span>{definition.subtitle}</span>
        </div>
        {definition.kind === 'game' && !board && (
          <button
            type="button"
            className="toy-drawer-card__trophy"
            onClick={() => setBoard({})}
            aria-label={s.leaderboard}
            title={s.leaderboard}
          >
            <Trophy size={14} />
          </button>
        )}
      </header>

      <div className="toy-drawer-card__body">
        {active ? (
          <Suspense
            fallback={
              <div className="toy-drawer-card__preview is-loading" role="status">
                <span className="toy-drawer-card__preview-icon" aria-hidden="true">{definition.icon}</span>
                <p>{s.loading}</p>
              </div>
            }
          >
            {definition.render({ active: active && !board, onGameOver: handleGameOver })}
          </Suspense>
        ) : (
          <div className="toy-drawer-card__preview">
            <span className="toy-drawer-card__preview-icon" aria-hidden="true">{definition.icon}</span>
            <p>{s.slide}</p>
          </div>
        )}

        {active && board && (
          <div className="toy-drawer-card__board">
            <LeaderboardModal
              game={definition.id}
              gameTitle={definition.title}
              pendingScore={board.score}
              onClose={() => setBoard(null)}
            />
          </div>
        )}
      </div>
    </article>
  );
}
