import { ArrowLeft, ArrowRight, ArrowUpRight, Clock3 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useI18n } from '@/i18n';
import type { Post, PostIndex } from '@/types';
import {
  coverStyle,
  getTranslation,
  postReadingTime,
  postUrl,
  postViewNames,
} from '@/lib/posts';
import { formatDate, viewTransitionStyle } from '@/lib/utils';
import { Reveal } from '@/components/Reveal';

interface BlogPreviewProps {
  data: PostIndex | null;
  loading: boolean;
}

export function BlogPreview({ data, loading }: BlogPreviewProps) {
  const { t, lang, href, langName } = useI18n();
  const reduce = useReducedMotion();
  const posts = data?.posts ?? [];
  const pinned = useMemo(() => posts.filter((post) => post.featured), [posts]);
  const carousel = pinned.length ? pinned : posts.slice(0, 1);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const featured = carousel[active] ?? carousel[0];
  const rest = posts.filter((post) => post.slug !== featured?.slug).slice(0, 2);

  useEffect(() => {
    setActive(0);
  }, [data, lang]);

  useEffect(() => {
    if (reduce || paused || carousel.length < 2) return;
    const timer = window.setInterval(() => {
      setActive((value) => (value + 1) % carousel.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [carousel.length, paused, reduce]);

  const step = (direction: -1 | 1) => {
    setActive((value) => (value + direction + carousel.length) % carousel.length);
  };

  const renderMeta = (post: Post) => {
    const translation = getTranslation(post, lang);
    return (
      <div className="note-meta mono">
        <span>{formatDate(post.date, lang)}</span>
        <span className="note-meta__sep" aria-hidden="true" />
        <span>
          <Clock3 size={11} aria-hidden="true" /> {postReadingTime(post, lang)} {t.notes.readTime}
        </span>
        {translation.fallback && (
          <>
            <span className="note-meta__sep" aria-hidden="true" />
            <span>{langName(translation.lang)}</span>
          </>
        )}
      </div>
    );
  };

  return (
    <section className="notes-preview section" id="notes-preview">
      <div className="container">
        <div className="section-head section-head--split">
          <Reveal>
            <span className="eyebrow">{t.notes.eyebrow}</span>
            <h2 className="section-title">{t.notes.title}</h2>
          </Reveal>
          <Reveal delay={0.06} className="section-head__aside">
            <p>{t.notes.intro}</p>
            <a className="text-cta" href={href('/blog.html')}>
              {t.notes.cta} <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </Reveal>
        </div>

        {loading && (
          <div className="notes-loading">
            <div className="skeleton skeleton--feature" />
            <div className="notes-loading__col">
              <div className="skeleton skeleton--row" />
              <div className="skeleton skeleton--row" />
            </div>
          </div>
        )}

        {!loading && posts.length === 0 && (
          <Reveal className="notes-empty">
            <span className="mono">404 / EMPTY NOTEBOOK</span>
            <p>{t.notes.empty}</p>
          </Reveal>
        )}

        {!loading && featured && (
          <div className="notes-layout">
            <Reveal className="featured-note">
              <div
                className="featured-note__stage"
                role="region"
                aria-roledescription="carousel"
                aria-label={t.notes.pinned}
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                onFocusCapture={() => setPaused(true)}
                onBlurCapture={() => setPaused(false)}
              >
                <motion.a
                  key={`${featured.slug}-${lang}`}
                  className="featured-note__link"
                  href={href(postUrl(featured, lang))}
                  data-cursor-label={t.notes.view}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="featured-note__cover" style={{ ...coverStyle(featured.cover), ...viewTransitionStyle(postViewNames(featured.slug).cover) }}>
                    <span className="featured-note__tag mono">
                      {pinned.length > 1 ? t.notes.pinned : t.notes.latest}
                    </span>
                    <span className="featured-note__stamp mono">KEENRAN / NOTES</span>
                  </div>
                  <div className="featured-note__body">
                    {renderMeta(featured)}
                    <h3 style={viewTransitionStyle(postViewNames(featured.slug).title)}>
                      {getTranslation(featured, lang).title}
                    </h3>
                    <p>{getTranslation(featured, lang).excerpt}</p>
                    <div className="featured-note__tags">
                      {featured.tags.slice(0, 3).map((tag) => (
                        <span className="tag" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </div>
                    <span className="featured-note__cta mono">
                      {t.notes.view} <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </motion.a>

                {carousel.length > 1 && (
                  <div className="featured-note__nav">
                    <button
                      type="button"
                      className="featured-note__arrow"
                      onClick={() => step(-1)}
                      aria-label="Previous pinned note"
                    >
                      <ArrowLeft size={13} />
                    </button>
                    <div className="featured-note__dots">
                      {carousel.map((post, index) => (
                        <button
                          key={post.slug}
                          type="button"
                          className={index === active ? 'is-active' : ''}
                          onClick={() => setActive(index)}
                          aria-label={`Show ${getTranslation(post, lang).title}`}
                          aria-current={index === active ? 'true' : undefined}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="featured-note__arrow"
                      onClick={() => step(1)}
                      aria-label="Next pinned note"
                    >
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>
            </Reveal>

            <div className="notes-side">
              {rest.map((post, index) => {
                const translation = getTranslation(post, lang);
                return (
                  <Reveal key={post.slug} delay={0.08 + index * 0.05}>
                    <a
                      className="note-row"
                      href={href(postUrl(post, lang))}
                      data-cursor-label={t.notes.view}
                    >
                      <div
                        className="note-row__thumb"
                        style={{ ...coverStyle(post.cover), ...viewTransitionStyle(postViewNames(post.slug).cover) }}
                      />
                      <div className="note-row__content">
                        <span className="note-row__index mono">0{index + 2}</span>
                        {renderMeta(post)}
                        <h4 style={viewTransitionStyle(postViewNames(post.slug).title)}>{translation.title}</h4>
                        <p>{translation.excerpt}</p>
                      </div>
                      <span className="note-row__arrow" aria-hidden="true">
                        <ArrowUpRight size={18} />
                      </span>
                    </a>
                  </Reveal>
                );
              })}
              <Reveal className="notes-side__footer" delay={0.15}>
                <span className="mono">{String(posts.length).padStart(2, '0')} NOTES / STILL WRITING</span>
                <a href={href('/blog.html')} className="notes-side__all">
                  {t.common.viewAll} <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </Reveal>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
