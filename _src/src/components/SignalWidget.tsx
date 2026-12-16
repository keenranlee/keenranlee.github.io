import { RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import { loadToyState, saveToyState } from './toys/storage';

export function SignalWidget() {
  const { t, lang } = useI18n();
  const [seed, setSeed] = useState(() => loadToyState('signal', Math.floor(Math.random() * 1000)));
  useEffect(() => {
    saveToyState('signal', seed);
  }, [seed]);
  const signals = t.toys.signal.signals;
  const picked = useMemo(() => signals[seed % signals.length], [seed, signals]);

  return (
    <article className="toy-card signal-widget">
      <div className="toy-card__head mono">
        <span className="toy-card__tag">
          <span className="status-dot" /> {t.toys.signal.eyebrow}
        </span>
        <span>WIDGET / 03</span>
      </div>

      <div className="signal-widget__body">
        <div className="signal-widget__orbit" aria-hidden="true">
          <span className="signal-widget__ring signal-widget__ring--one" />
          <span className="signal-widget__ring signal-widget__ring--two" />
          <span className="signal-widget__core"><Sparkles size={19} /></span>
          <span className="signal-widget__star signal-widget__star--a">✦</span>
          <span className="signal-widget__star signal-widget__star--b">✧</span>
        </div>

        <div className="signal-widget__copy">
          <span className="eyebrow eyebrow--small">{t.toys.signal.title}</span>
          <blockquote key={`${lang}-${seed}`} className="serif">
            “{picked}”
          </blockquote>
          <div className="signal-widget__bottom">
            <span className="mono">{t.toys.signal.note}</span>
            <button
              type="button"
              className="signal-widget__shuffle"
              onClick={() => setSeed((value) => value + 1 + Math.floor(Math.random() * 7))}
            >
              <RefreshCw size={13} aria-hidden="true" />
              {t.toys.signal.shuffle}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
