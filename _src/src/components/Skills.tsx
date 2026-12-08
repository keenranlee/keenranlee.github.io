import { Reveal } from '@/components/Reveal';
import { useI18n } from '@/i18n';

export function Skills() {
  const { t } = useI18n();

  return (
    <section className="skills section" id="skills">
      <div className="container">
        <div className="section-head section-head--split">
          <Reveal>
            <span className="eyebrow">{t.skills.eyebrow}</span>
            <h2 className="section-title">{t.skills.title}</h2>
          </Reveal>
          <Reveal delay={0.08} className="section-head__aside">
            <p>{t.skills.intro}</p>
            <span className="section-head__note mono">↳ {t.skills.footnote}</span>
          </Reveal>
        </div>

        <div className="skills-list">
          {t.skills.categories.map((category, index) => (
            <Reveal key={category.name} delay={index * 0.04}>
              <div
                className="skill-row"
                onPointerMove={(event) => {
                  const target = event.currentTarget;
                  const rect = target.getBoundingClientRect();
                  target.style.setProperty('--spot-x', `${((event.clientX - rect.left) / rect.width) * 100}%`);
                  target.style.setProperty('--spot-y', `${((event.clientY - rect.top) / rect.height) * 100}%`);
                }}
              >
                <span className="skill-row__number mono">{String(index + 1).padStart(2, '0')}</span>
                <div className="skill-row__title">
                  <h3>{category.name}</h3>
                  <p>{category.blurb}</p>
                </div>
                <div className="skill-row__tools">
                  {category.tools.map((tool) => (
                    <span className="skill-chip mono" key={tool}>
                      {tool}
                    </span>
                  ))}
                </div>
                <span className="skill-row__deco" aria-hidden="true">
                  {category.name.slice(0, 1)}
                </span>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="skills-learning" delay={0.08}>
          <span className="skills-learning__label mono">{t.skills.learningLabel}</span>
          <span className="skills-learning__value serif">{t.skills.learningValue}</span>
          <span className="skills-learning__mark" aria-hidden="true">
            ∞
          </span>
        </Reveal>
      </div>
    </section>
  );
}
