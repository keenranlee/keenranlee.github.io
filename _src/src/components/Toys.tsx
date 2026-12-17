import { useI18n } from '@/i18n';
import { Reveal } from '@/components/Reveal';
import { SignalWidget } from '@/components/SignalWidget';
import { ToyDrawer } from '@/components/toys/ToyDrawer';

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

        <Reveal delay={0.08}>
          <ToyDrawer />
        </Reveal>

        <Reveal delay={0.1} className="toys-signal">
          <SignalWidget />
        </Reveal>
      </div>
    </section>
  );
}
