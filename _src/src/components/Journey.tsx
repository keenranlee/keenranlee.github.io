import { BookOpen, Compass, GraduationCap, MoveDown, Sprout } from 'lucide-react';
import { useI18n } from '@/i18n';
import { Reveal } from '@/components/Reveal';
import { cx } from '@/lib/utils';

const stageIcons = [Sprout, BookOpen, GraduationCap, Compass];
const stageTones = ['lime', 'iris', 'coral', 'muted'];

export function Journey() {
  const { t } = useI18n();

  return (
    <section className="journey section" id="journey">
      <div className="journey__glow" aria-hidden="true" />
      <div className="container">
        <div className="section-head section-head--split">
          <Reveal>
            <span className="eyebrow">{t.journey.eyebrow}</span>
            <h2 className="section-title">{t.journey.title}</h2>
          </Reveal>
          <Reveal delay={0.06} className="section-head__aside">
            <p>{t.journey.intro}</p>
            <span className="section-head__note mono">↳ {t.journey.footnote}</span>
          </Reveal>
        </div>

        <div className="journey-rail">
          <div className="journey-line" aria-hidden="true">
            <span />
          </div>
          {t.journey.stages.map((stage, index) => {
            const Icon = stageIcons[index] ?? Compass;
            const isFuture = index === t.journey.stages.length - 1;
            return (
              <Reveal key={`${stage.stage}-${stage.name}`} delay={index * 0.06}>
                <article
                  className={cx('journey-stop', `journey-stop--${stageTones[index]}`, isFuture && 'is-future')}
                >
                  <div className="journey-stop__marker" aria-hidden="true">
                    <span className="journey-stop__node">
                      <Icon size={17} strokeWidth={1.6} />
                    </span>
                    <span className="journey-stop__connector" />
                  </div>

                  <div className="journey-stop__meta mono">
                    <span className="journey-stop__index">0{index + 1}</span>
                    <span>{stage.stage}</span>
                    <span className="journey-stop__year">{t.journey.yearLabel}</span>
                  </div>

                  <div className="journey-stop__card">
                    <div className="journey-stop__top">
                      <span className="journey-stop__number serif">0{index + 1}</span>
                      {stage.status && <span className="journey-stop__status mono">{stage.status}</span>}
                    </div>
                    <h3>{stage.name}</h3>
                    <span className="journey-stop__alt">{stage.nameAlt}</span>
                    <p>{stage.note}</p>
                    {isFuture && (
                      <div className="journey-stop__blank" aria-hidden="true">
                        <MoveDown size={14} />
                        <span className="mono">TO BE CONTINUED</span>
                      </div>
                    )}
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>

        <div className="journey-foot mono">
          <span>THE ROAD HERE / 求學軌跡</span>
          <span>YEARS INTENTIONALLY BLANK</span>
        </div>
      </div>
    </section>
  );
}
