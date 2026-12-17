import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Trophy } from 'lucide-react';
import type { ToyDefinition, ToyProps } from './types';
import { useToyText } from './text';

interface ToyCardProps {
  definition: ToyDefinition;
  onGameOver: ToyProps['onGameOver'];
  onOpenLeaderboard?: (gameId: string) => void;
}

export function ToyCard({ definition, onGameOver, onOpenLeaderboard }: ToyCardProps) {
  const { s } = useToyText();
  const cardRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);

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

  return (
    <article
      ref={cardRef}
      className={`toy-drawer-card${active ? ' is-active' : ''}`}
      data-toy={definition.id}
      style={{ '--toy-grow': definition.frame.grow } as CSSProperties}
    >
      <header className="toy-drawer-card__head">
        <span className="toy-drawer-card__icon" aria-hidden="true">{definition.icon}</span>
        <div className="toy-drawer-card__title">
          <strong>{definition.title}</strong>
          <span>{definition.subtitle}</span>
        </div>
        {onOpenLeaderboard && definition.kind === 'game' && (
          <button
            type="button"
            className="toy-drawer-card__trophy"
            onClick={() => onOpenLeaderboard(definition.id)}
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
            {definition.render({ active, onGameOver })}
          </Suspense>
        ) : (
          <div className="toy-drawer-card__preview">
            <span className="toy-drawer-card__preview-icon" aria-hidden="true">{definition.icon}</span>
            <p>{s.slide}</p>
          </div>
        )}
      </div>
    </article>
  );
}
