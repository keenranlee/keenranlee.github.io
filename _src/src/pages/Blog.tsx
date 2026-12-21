import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  Search,
  Share2,
  Tag,
  X,
} from 'lucide-react';
import { useI18n, usePageMeta } from '@/i18n';
import { VisitorCount } from '@/components/VisitorCount';
import { BlogComments } from '@/components/BlogComments';
import type { Post } from '@/types';
import {
  availableLangs,
  collectTags,
  coverStyle,
  filterPosts,
  getTranslation,
  postReadingTime,
  postUrl,
  postViewNames,
} from '@/lib/posts';
import { usePostsData } from '@/lib/usePostsData';
import { copyText, formatDate, formatDateLong, viewTransitionStyle, cx } from '@/lib/utils';
import { renderMarkdown, type TocItem } from '@/lib/markdown';
import { showToast } from '@/lib/toast';
import { SiteNav } from '@/components/SiteNav';
import { SiteFooter } from '@/components/SiteFooter';
import { CommandPalette } from '@/components/CommandPalette';
import { ToastHost } from '@/components/Toast';
import { Cursor } from '@/components/Cursor';
import { Reveal } from '@/components/Reveal';
import { ArticleHTML } from '@/components/ArticleHTML';
import { ReadingProgress } from '@/components/ReadingProgress';
import { GithubIcon } from '@/components/icons';

function BlogHeader({
  count,
  languages,
  updated,
}: {
  count: number;
  languages: number;
  updated: string;
}) {
  const { t, lang } = useI18n();
  return (
    <header className="blog-hero">
      <div className="blog-hero__bg" aria-hidden="true">
        <div className="blog-hero__orb blog-hero__orb--one" />
        <div className="blog-hero__orb blog-hero__orb--two" />
        <div className="blog-hero__grid" />
        <span className="blog-hero__ghost">NOTES</span>
      </div>
      <div className="container blog-hero__inner">
        <Reveal>
          <span className="eyebrow">{t.blog.eyebrow}</span>
        </Reveal>
        <Reveal delay={0.05}>
          <h1 className="blog-hero__title">{t.blog.title}</h1>
        </Reveal>
        <Reveal delay={0.1}>
          <p className="blog-hero__intro">{t.blog.intro}</p>
        </Reveal>
        <Reveal delay={0.15} className="blog-hero__stats">
          <div>
            <span className="blog-hero__stat-value mono">{String(count).padStart(2, '0')}</span>
            <span className="blog-hero__stat-label mono">{t.blog.notesCount}</span>
          </div>
          <div>
            <span className="blog-hero__stat-value mono">{String(languages).padStart(2, '0')}</span>
            <span className="blog-hero__stat-label mono">{t.blog.languagesCount}</span>
          </div>
          <div>
            <span className="blog-hero__stat-value blog-hero__stat-value--small mono">
              {formatDate(updated, lang)}
            </span>
            <span className="blog-hero__stat-label mono">{t.blog.lastUpdated}</span>
          </div>
          <span className="blog-hero__status mono">
            <span className="status-dot" /> LIVE / PUBLIC
          </span>
        </Reveal>
      </div>
      <div className="blog-hero__scroll mono" aria-hidden="true">
        <span />
        SCROLL
      </div>
    </header>
  );
}

function PostCard({ post, index, className }: { post: Post; index: number; className?: string }) {
  const { t, lang, langName } = useI18n();
  const translation = getTranslation(post, lang);
  const coverNames = postViewNames(post.slug);

  return (
    <Reveal className={cx('post-card-cell', className)} delay={Math.min(index * 0.04, 0.24)}>
      <a
        className="post-card"
        href={postUrl(post, lang)}
        data-cursor-label={t.common.readMore}
      >
        <div
          className="post-card__cover"
          style={{ ...coverStyle(post.cover), ...viewTransitionStyle(coverNames.cover) }}
        >
          <span className="post-card__index mono">{String(index + 1).padStart(2, '0')}</span>
          {translation.fallback && (
            <span className="post-card__lang mono">{langName(translation.lang)}</span>
          )}
          <span className="post-card__cover-line" aria-hidden="true" />
        </div>
        <div className="post-card__body">
          <div className="post-card__meta mono">
            <span>{formatDate(post.date, lang)}</span>
            <span className="post-card__meta-dot" aria-hidden="true" />
            <span>
              <Clock3 size={11} aria-hidden="true" /> {postReadingTime(post, lang)} {t.blog.minRead}
            </span>
          </div>
          <h2 className="post-card__title" style={viewTransitionStyle(coverNames.title)}>
            {translation.title}
          </h2>
          <p className="post-card__excerpt">{translation.excerpt}</p>
          <div className="post-card__bottom">
            <div className="post-card__tags">
              {post.tags.slice(0, 3).map((tag) => (
                <span className="tag tag--small" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
            <span className="post-card__arrow" aria-hidden="true">
              <ArrowUpRight size={17} />
            </span>
          </div>
        </div>
      </a>
    </Reveal>
  );
}

function FeaturedPost({ post }: { post: Post }) {
  const { t, lang } = useI18n();
  const translation = getTranslation(post, lang);
  const coverNames = postViewNames(post.slug);
  return (
    <Reveal className="blog-featured">
      <a
        className="blog-featured__link"
        href={postUrl(post, lang)}
        data-cursor-label={t.common.readMore}
      >
        <div
          className="blog-featured__cover"
          style={{ ...coverStyle(post.cover), ...viewTransitionStyle(coverNames.cover) }}
        >
          <span className="blog-featured__label mono">{t.blog.featuredLabel} / {formatDate(post.date, lang)}</span>
          <span className="blog-featured__cover-note mono">KEENRAN / NOTEBOOK</span>
        </div>
        <div className="blog-featured__body">
          <div className="blog-featured__meta mono">
            <span>{post.tags[0] ?? 'NOTE'}</span>
            <span className="post-card__meta-dot" aria-hidden="true" />
            <span>
              <Clock3 size={11} aria-hidden="true" /> {postReadingTime(post, lang)} {t.blog.minRead}
            </span>
          </div>
          <h2 className="blog-featured__title" style={viewTransitionStyle(coverNames.title)}>
            {translation.title}
          </h2>
          <p className="blog-featured__excerpt">{translation.excerpt}</p>
          <div className="blog-featured__bottom">
            <div className="post-card__tags">
              {post.tags.slice(0, 4).map((tag) => (
                <span className="tag tag--small" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
            <span className="blog-featured__read mono">
              {t.common.readMore} <ArrowRight size={14} aria-hidden="true" />
            </span>
          </div>
        </div>
      </a>
    </Reveal>
  );
}

function BlogList() {
  const { t, lang, href } = useI18n();
  const { data, loading } = usePostsData();
  usePageMeta(t.meta.blogTitle, t.meta.blogDescription);
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const [tag, setTag] = useState<string | null>(() => new URLSearchParams(window.location.search).get('tag'));
  const posts = data?.posts ?? [];
  const tags = useMemo(() => collectTags(posts).slice(0, 10), [posts]);
  const shown = useMemo(() => filterPosts(posts, lang, query, tag), [posts, lang, query, tag]);
  const filtered = Boolean(query.trim() || tag);
  const featured = !filtered ? shown.find((post) => post.featured) ?? shown[0] : undefined;
  const rest = featured ? shown.filter((post) => post.slug !== featured.slug) : shown;
  const languages = new Set(posts.flatMap((post) => availableLangs(post))).size;

  useEffect(() => {
    const url = new URL(window.location.href);
    if (query.trim()) url.searchParams.set('q', query.trim());
    else url.searchParams.delete('q');
    if (tag) url.searchParams.set('tag', tag);
    else url.searchParams.delete('tag');
    window.history.replaceState({}, '', url);
  }, [query, tag]);

  return (
    <div className="blog-page">
      <BlogHeader count={posts.length} languages={languages || 2} updated={data?.updatedAt ?? new Date().toISOString()} />

      <main id="main" className="blog-main">
        <div className="container">
          <div className="blog-toolbar">
            <div className="blog-search">
              <Search size={18} strokeWidth={1.6} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.blog.search}
                aria-label={t.blog.search}
                spellCheck={false}
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label={t.blog.clearFilters}>
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="blog-filters" role="group" aria-label={t.blog.tags}>
              <button
                type="button"
                className={cx('tag-filter', !tag && 'is-active')}
                onClick={() => setTag(null)}
                aria-pressed={!tag}
              >
                {t.blog.allTags}
              </button>
              {tags.map(([name, count]) => (
                <button
                  type="button"
                  key={name}
                  className={cx('tag-filter', tag === name && 'is-active')}
                  onClick={() => setTag(tag === name ? null : name)}
                  aria-pressed={tag === name}
                >
                  {name}
                  <span>{String(count).padStart(2, '0')}</span>
                </button>
              ))}
            </div>
            <div className="blog-results mono">
              {t.blog.searchSummary.replace('{n}', String(shown.length).padStart(2, '0'))}
              {(query || tag) && (
                <button
                  type="button"
                  className="blog-results__clear"
                  onClick={() => {
                    setQuery('');
                    setTag(null);
                  }}
                >
                  {t.blog.clearFilters} <X size={11} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {loading && (
            <div className="blog-loading">
              <div className="skeleton skeleton--blog-feature" />
              <div className="blog-loading__grid">
                <div className="skeleton skeleton--blog" />
                <div className="skeleton skeleton--blog" />
                <div className="skeleton skeleton--blog" />
              </div>
            </div>
          )}

          {!loading && shown.length === 0 && (
            <div className="blog-empty">
              <span className="blog-empty__mark serif">∅</span>
              <h2>{t.blog.noResultsTitle}</h2>
              <p>{t.blog.noResultsBody}</p>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setQuery('');
                  setTag(null);
                }}
              >
                {t.blog.clearFilters}
              </button>
            </div>
          )}

          {!loading && featured && (
            <div className="blog-listing">
              <FeaturedPost post={featured} />
              <div className="post-grid">
                {rest.map((post, index) => (
                  <PostCard post={post} index={index} key={post.slug} />
                ))}
              </div>
            </div>
          )}

          {!loading && !featured && shown.length > 0 && (
            <div className="post-grid post-grid--filtered">
              {shown.map((post, index) => (
                <PostCard post={post} index={index} key={post.slug} />
              ))}
            </div>
          )}

          <div className="blog-foot mono">
            <span>{t.common.madeWith}</span>
            <a href={href('/')}>
              <ArrowLeft size={12} aria-hidden="true" /> {t.common.backHome}
            </a>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function useActiveHeading(items: TocItem[], key: string) {
  const [active, setActive] = useState<string | null>(items[0]?.id ?? null);

  useEffect(() => {
    if (!items.length) return;
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => Boolean(element));
    if (!headings.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-18% 0px -68% 0px', threshold: [0, 1] },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, [items, key]);

  return active;
}

function ArticleView({ slug }: { slug: string }) {
  const { t, lang, langName, href } = useI18n();
  const { data, loading } = usePostsData();
  const posts = data?.posts ?? [];
  const post = posts.find((item) => item.slug === slug);
  const translation = post ? getTranslation(post, lang) : null;
  const rendered = useMemo(
    () => (translation ? renderMarkdown(translation.content) : { html: '', toc: [] }),
    [translation],
  );
  const activeHeading = useActiveHeading(rendered.toc, `${slug}-${lang}`);
  const [copied, setCopied] = useState(false);
  const featured = post?.featured;
  const index = posts.findIndex((item) => item.slug === slug);
  const next = index > 0 ? posts[index - 1] : undefined;
  const previous = index >= 0 && index < posts.length - 1 ? posts[index + 1] : undefined;

  usePageMeta(
    post && translation ? `${translation.title} — Keenran Lee` : t.meta.blogTitle,
    post && translation ? translation.excerpt : t.meta.blogDescription,
    post && translation ? 'article' : 'website',
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [slug]);

  useEffect(() => {
    if (!post || !translation) return;
    const origin = window.location.origin;
    const url = new URL(postUrl(post, lang), origin).href;
    const rawCover = post.cover || '';
    const image = rawCover.startsWith('/')
      ? `${origin}${rawCover}`
      : /^https?:\/\//.test(rawCover)
        ? rawCover
        : `${origin}/og.png`;
    const structured = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: translation.title,
      description: translation.excerpt || t.meta.blogDescription,
      datePublished: post.date,
      dateModified: post.updated || post.date,
      inLanguage: lang === 'yue' ? 'zh-HK' : lang === 'zh' ? 'zh-CN' : 'en',
      keywords: post.tags.join(', '),
      image,
      url,
      mainEntityOfPage: url,
      author: {
        '@type': 'Person',
        name: 'Keenran Lee',
        alternateName: ['李键宏', '李鍵宏'],
        url: 'https://keenranlee.github.io/',
      },
    };
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'article-structured-data';
    script.textContent = JSON.stringify(structured);
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [post, translation, lang, t.meta.blogDescription]);

  const copyLink = async () => {
    await copyText(window.location.href);
    setCopied(true);
    showToast(t.blog.copied);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: translation?.title, url: window.location.href });
        return;
      } catch {
        // user cancelled — fall back to copying
      }
    }
    await copyLink();
  };

  if (loading) {
    return (
      <div className="blog-page">
        <main id="main" className="blog-main blog-main--article">
          <div className="container article-loading">
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--cover" />
            <p className="mono">{t.blog.loading}</p>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (!post || !translation) {
    return (
      <div className="blog-page">
        <main id="main" className="blog-main blog-main--article">
          <div className="container article-missing">
            <span className="mono">404 / NOTE NOT FOUND</span>
            <h1>{t.blog.notFoundTitle}</h1>
            <p>{t.blog.notFoundBody}</p>
            <a className="btn btn--solid" href={href('/blog.html')}>
              <ArrowLeft size={15} aria-hidden="true" /> {t.blog.back}
            </a>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const coverNames = postViewNames(post.slug);
  const langs = availableLangs(post);

  return (
    <div className="blog-page article-page">
      <ReadingProgress targetId="article" />
      <main id="main" className="blog-main blog-main--article">
        <div className="container">
          <a className="article-back mono" href={href('/blog.html')}>
            <ArrowLeft size={14} aria-hidden="true" /> {t.blog.back}
          </a>

          <article id="article" className="article">
            <header className="article-head">
              <div className="article-head__top">
                <div className="article-tags">
                  {post.tags.map((tag) => (
                    <span className="tag" key={tag}>
                      <Tag size={10} aria-hidden="true" /> {tag}
                    </span>
                  ))}
                </div>
                <div className="article-actions">
                  <button type="button" onClick={share} className="icon-btn" aria-label={t.blog.share} title={t.blog.share}>
                    <Share2 size={16} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={copyLink} className="icon-btn" aria-label={t.blog.copyLink} title={t.blog.copyLink}>
                    {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <h1 className="article-title" style={viewTransitionStyle(coverNames.title)}>
                {translation.title}
              </h1>
              {translation.excerpt && <p className="article-excerpt">{translation.excerpt}</p>}

              <div className="article-meta">
                <div className="article-author">
                  <img
                    src="https://github.com/keenranlee.png?size=96"
                    alt={t.hero.avatarAlt}
                    width="38"
                    height="38"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <strong>Keenran Lee / {t.hero.name}</strong>
                    <span className="mono">{t.blog.authorRole}</span>
                  </div>
                </div>
                <span className="article-meta__sep" aria-hidden="true" />
                <span className="article-meta__item mono">
                  <CalendarDays size={13} aria-hidden="true" /> {formatDateLong(post.date, lang)}
                </span>
                <span className="article-meta__item mono">
                  <Clock3 size={13} aria-hidden="true" /> {postReadingTime(post, lang)} {t.blog.minRead}
                </span>
                <VisitorCount slug={post.slug} />
                {featured && <span className="article-meta__feature mono">★ {t.blog.featuredLabel}</span>}
              </div>

              {translation.fallback && (
                <div className="article-lang-note">
                  <span className="status-dot" aria-hidden="true" />
                  <span>{t.blog.fallback.replace('{lang}', langName(translation.lang))}</span>
                  {langs.length > 1 && (
                    <span className="article-lang-note__langs mono">{langs.map((code) => langName(code)).join(' / ')}</span>
                  )}
                </div>
              )}
            </header>

            <div
              className="article-cover"
              style={{ ...coverStyle(post.cover), ...viewTransitionStyle(coverNames.cover) }}
              role="img"
              aria-label={translation.title}
            >
              <span className="article-cover__label mono">KEENRAN / NOTES / {post.date.slice(0, 4)}</span>
              <span className="article-cover__slug mono">{post.slug}</span>
            </div>

            <div className="article-layout">
              <aside className="article-aside">
                {rendered.toc.length > 0 && (
                  <nav className="toc" aria-label={t.blog.toc}>
                    <span className="toc__title mono">{t.blog.toc}</span>
                    <ul>
                      {rendered.toc.map((item) => (
                        <li key={item.id} className={`toc__item toc__item--${item.level} ${activeHeading === item.id ? 'is-active' : ''}`}>
                          <a href={`#${item.id}`} aria-current={activeHeading === item.id ? 'location' : undefined}>
                            {item.text}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                )}
                <div className="article-aside__stamp mono">
                  <span>{t.blog.articleLanguage}</span>
                  <strong>{langs.map((code) => langName(code)).join(' · ')}</strong>
                </div>
              </aside>

              <div className="article-content">
                <details className="toc-mobile">
                  <summary>
                    <span>{t.blog.toc}</span>
                    <span className="mono">{rendered.toc.length}</span>
                  </summary>
                  <ul>
                    {rendered.toc.map((item) => (
                      <li key={item.id} className={`toc__item--${item.level}`}>
                        <a href={`#${item.id}`}>{item.text}</a>
                      </li>
                    ))}
                  </ul>
                </details>

                <ArticleHTML html={rendered.html} />

                <BlogComments slug={post.slug} />

                <footer className="article-footer">
                  <div className="article-end">
                    <span className="mono">END / {post.slug.toUpperCase()}</span>
                    <span className="article-end__line" aria-hidden="true" />
                    <span className="serif">thanks for reading.</span>
                  </div>
                  <div className="article-share">
                    <span className="mono">{t.blog.share}</span>
                    <button type="button" className="btn btn--ghost btn--small" onClick={share}>
                      <Share2 size={14} aria-hidden="true" /> {t.blog.share}
                    </button>
                    <button type="button" className="btn btn--ghost btn--small" onClick={copyLink}>
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      {copied ? t.blog.copied : t.blog.copyLink}
                    </button>
                  </div>
                </footer>

                <div className="article-author-card">
                  <img
                    src="https://github.com/keenranlee.png?size=160"
                    alt={t.hero.avatarAlt}
                    width="72"
                    height="72"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                  <div className="article-author-card__body">
                    <span className="eyebrow eyebrow--small">WRITTEN BY</span>
                    <h3>Keenran Lee / {t.hero.name}</h3>
                    <p>{t.blog.authorRole}. {t.contact.response}</p>
                  </div>
                  <div className="article-author-card__links">
                    <a href="https://github.com/keenranlee" target="_blank" rel="noreferrer" aria-label="GitHub">
                      <GithubIcon size={17} />
                    </a>
                    <a href={href('/blog.html')} className="mono">
                      {t.blog.allNotes} <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <nav className="article-nav" aria-label={t.blog.keepReading}>
                  {previous ? (
                    <a href={postUrl(previous, lang)} className="article-nav__item article-nav__item--prev">
                      <span className="mono"><ArrowLeft size={13} aria-hidden="true" /> {t.blog.prev}</span>
                      <strong>{getTranslation(previous, lang).title}</strong>
                    </a>
                  ) : (
                    <span className="article-nav__spacer" />
                  )}
                  {next ? (
                    <a href={postUrl(next, lang)} className="article-nav__item article-nav__item--next">
                      <span className="mono">{t.blog.next} <ArrowRight size={13} aria-hidden="true" /></span>
                      <strong>{getTranslation(next, lang).title}</strong>
                    </a>
                  ) : (
                    <span className="article-nav__spacer" />
                  )}
                </nav>
              </div>
            </div>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function BlogPage() {
  const slug = new URLSearchParams(window.location.search).get('post');

  return (
    <>
      <Cursor />
      <SiteNav page="blog" />
      {slug ? <ArticleView slug={slug} /> : <BlogList />}
      <CommandPalette />
      <ToastHost />
    </>
  );
}
