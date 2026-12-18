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
  const [loaded, setLoaded] = useState(false);
  const [mountKey, setMountKey] = useState(0);
  const activeRef = useRef(false);
  const everActiveRef = useRef(false);
  const [board, setBoard] = useState<{
    score?: { value: number; extra?: Record<string, unknown> } | null;
  } | null>(null);

  useEffect(() => {
    const node = cardRef.current;
    if (!node) return;
    // Load once any part of the card enters the viewport; pause unless the
    // entire card is visible. Content always stays rendered so paused cards
    // never collapse into a blank placeholder.
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const ratio = entry.intersectionRatio ?? 0;
        const intersects = Boolean(entry.isIntersecting && ratio > 0);
        if (intersects) setLoaded(true);
        const full = Boolean(intersects && ratio >= 0.999);
        if (full) {
          // Coming back after a pause: remount so the game/toy restores from
          // localStorage and waits for a manual Continue instead of resuming
          // itself automatically.
          if (!activeRef.current && everActiveRef.current) {
            setMountKey((key) => key + 1);
            setBoard(null);
          }
          everActiveRef.current = true;
          activeRef.current = true;
          setActive(true);
        } else {
          activeRef.current = false;
          setActive(false);
        }
      },
      { threshold: [0, 0.01, 0.1, 0.5, 0.9, 0.97, 0.985, 0.995, 0.999, 1] },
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
      className={`toy-drawer-card${active ? ' is-active' : ''}${loaded ? ' is-loaded' : ''}`}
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
        {loaded ? (
          <Suspense
            fallback={
              <div className="toy-drawer-card__preview is-loading" role="status">
                <span className="toy-drawer-card__preview-icon" aria-hidden="true">{definition.icon}</span>
                <p>{s.loading}</p>
              </div>
            }
          >
            <div key={mountKey} className="toy-drawer-card__instance">
              {definition.render({ active: active && !board, onGameOver: handleGameOver })}
            </div>
          </Suspense>
        ) : (
          <div className="toy-drawer-card__preview">
            <span className="toy-drawer-card__preview-icon" aria-hidden="true">{definition.icon}</span>
            <p>{s.slide}</p>
          </div>
        )}

        {board && (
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
