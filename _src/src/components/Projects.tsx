import { ArrowUpRight } from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { projects } from '@/data/projects';
import { Reveal } from '@/components/Reveal';
import { TiltCard } from '@/components/TiltCard';
import { ProjectArt } from '@/components/ProjectArt';
import { cx } from '@/lib/utils';

export function Projects() {
  const { t, lang } = useI18n();

  const card = (project: (typeof projects)[number], index: number) => {
    const isFeatured = Boolean(project.featured);
    return (
      <Reveal
        key={project.name}
        className={cx('project-cell', isFeatured && 'project-cell--featured')}
        delay={index * 0.04}
      >
        <TiltCard
          className={cx('project-card', isFeatured && 'project-card--featured')}
          maxTilt={isFeatured ? 2.2 : 4}
        >
          <a
            className="project-card__link"
            href={project.href}
            target="_blank"
            rel="noreferrer"
            data-cursor-label={t.projects.view}
          >
            <div className="project-card__art">
              <ProjectArt type={project.art} />
            </div>
            <div className="project-card__content">
              <div className="project-card__meta mono">
                <span>{project.kind}</span>
                <span>{project.year}</span>
              </div>
              <h3 className="project-card__title">
                {project.name}
                <span className="project-card__arrow" aria-hidden="true">
                  <ArrowUpRight size={isFeatured ? 30 : 22} strokeWidth={1.5} />
                </span>
              </h3>
              <p className="project-card__summary">{project.summary[lang]}</p>
              <div className="project-card__bottom">
                <div className="project-card__tags">
                  {project.tags.slice(0, 4).map((tag) => (
                    <span className="tag" key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
                {isFeatured && (
                  <span className="project-card__feature mono">
                    <span className="status-dot" /> {t.projects.featured}
                  </span>
                )}
              </div>
            </div>
          </a>
        </TiltCard>
      </Reveal>
    );
  };

  return (
    <section className="projects section" id="work">
      <div className="container">
        <div className="section-head section-head--split">
          <Reveal>
            <span className="eyebrow">{t.projects.eyebrow}</span>
            <h2 className="section-title">{t.projects.title}</h2>
          </Reveal>
          <Reveal delay={0.06} className="section-head__aside">
            <p>{t.projects.intro}</p>
          </Reveal>
        </div>

        <div className="projects-grid">{projects.map(card)}</div>

        <Reveal className="projects-more" delay={0.08}>
          <a
            className="projects-more__link"
            href="https://github.com/keenranlee?tab=repositories"
            target="_blank"
            rel="noreferrer"
          >
            <span className="projects-more__icon">
              <GithubIcon size={18} />
            </span>
            <span>{t.projects.more}</span>
            <span className="projects-more__arrow">
              <ArrowUpRight size={18} aria-hidden="true" />
            </span>
          </a>
          <span className="projects-more__note mono">OPEN SOURCE / IN PUBLIC</span>
        </Reveal>
      </div>
    </section>
  );
}
