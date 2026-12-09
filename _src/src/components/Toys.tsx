import { useI18n } from '@/i18n';
import { Reveal } from '@/components/Reveal';
import { MusicWidget } from '@/components/MusicWidget';
import { BeatPad } from '@/components/BeatPad';
import { SignalWidget } from '@/components/SignalWidget';

export function Toys() {
  const { t } = useI18n();

  return (
    <section className="toys section" id="toys">
      <div className="container">
        <div className="section-head section-head--split">
          <Reveal>
            <span className="eyebrow">{t.toys.eyebrow}</span>
            <h2 className="section-title">{t.toys.title}</h2>
          </Reveal>
          <Reveal delay={0.06} className="section-head__aside">
            <p>{t.toys.intro}</p>
            <span className="section-head__note mono">↳ LIVE / LOCAL / JUST FOR FUN</span>
          </Reveal>
        </div>

        <div className="toys-grid">
          <Reveal className="toys-grid__music">
            <MusicWidget />
          </Reveal>
          <Reveal className="toys-grid__beat" delay={0.06}>
            <BeatPad />
          </Reveal>
          <Reveal className="toys-grid__signal" delay={0.1}>
            <SignalWidget />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
