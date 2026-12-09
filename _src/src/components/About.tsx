import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { useGithub, githubDays } from '@/lib/github';
import { useLocalTime } from '@/lib/hooks';
import { Reveal } from '@/components/Reveal';
import { Terminal } from '@/components/Terminal';
import type { Post } from '@/types';
import { formatDate } from '@/lib/utils';

function CountUp({ value, duration = 1500 }: { value: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-10%' });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setDisplay(Math.round(eased * value));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration]);

  return <span ref={ref}>{new Intl.NumberFormat('en-GB').format(display)}</span>;
}

export function About({ posts }: { posts: Post[] }) {
  const { t, lang, href } = useI18n();
  const { profile, loading } = useGithub();
  const { time, zone } = useLocalTime();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const days = githubDays(profile);

  return (
    <section className="about section" id="about">
      <div className="about__glow" aria-hidden="true" />
      <div className="container">
        <div className="section-head">
          <Reveal>
            <span className="eyebrow">{t.about.eyebrow}</span>
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="section-title">{t.about.title}</h2>
          </Reveal>
        </div>

        <div className="about-grid">
          <Reveal className="about-card about-card--intro">
            <span className="card-index mono">A / 01</span>
            <div className="about-card__body">
              <p className="about-card__lead">{t.about.intro}</p>
              <p>{t.about.p2}</p>
              <div className="about-card__signature serif">{t.about.signature}</div>
            </div>
            <span className="about-card__glyph" aria-hidden="true">
              ✳
            </span>
          </Reveal>

          <Reveal className="about-card about-card--now" delay={0.08}>
            <div className="now-head">
              <span className="eyebrow eyebrow--small">{t.about.nowTitle}</span>
              <span className="now-time mono">{time}</span>
            </div>
            <ul className="now-list">
              {t.about.now.map((item, index) => (
                <li key={item}>
                  <span className="now-list__index mono">{String(index + 1).padStart(2, '0')}</span>
                  <span>{item}</span>
                  <span className={`now-list__dot ${index === 0 ? 'is-live' : ''}`} aria-hidden="true" />
                </li>
              ))}
            </ul>
            <div className="now-foot">
              <div className="now-status">
                <span className="status-dot" aria-hidden="true" />
                <span>{t.about.statusValue}</span>
              </div>
              <span className="now-zone mono">{zone}</span>
            </div>
          </Reveal>

          <Reveal className="about-card about-card--stats" delay={0.12}>
            <span className="card-index mono">GITHUB / LIVE</span>
            <div className="stats-grid">
              <div className="stat">
                <span className="stat__value">
                  <CountUp value={profile.public_repos} />
                </span>
                <span className="stat__label mono">{t.about.stats.repos}</span>
              </div>
              <div className="stat">
                <span className="stat__value">
                  <CountUp value={days} />
                </span>
                <span className="stat__label mono">{t.about.stats.days}</span>
              </div>
              <div className="stat stat--wide">
                <span className="stat__value stat__value--stack">{t.about.stats.stackValue}</span>
                <span className="stat__label mono">{t.about.stats.stack}</span>
              </div>
              <div className="stat">
                <span className="stat__value stat__value--serif">{t.about.stats.infinity}</span>
                <span className="stat__label mono">{t.about.stats.curiosity}</span>
              </div>
            </div>
            <div className="stats-foot">
              <div className="stats-person">
                <img
                  src={avatarFailed ? '/avatar.jpg' : 'https://github.com/keenranlee.png?size=160'}
                  alt={t.hero.avatarAlt}
                  width="48"
                  height="48"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
                <div>
                  <strong>@keenranlee</strong>
                  <span className="mono">{loading ? 'SYNCING…' : t.about.liveFrom}</span>
                </div>
              </div>
              <a
                className="stats-link"
                href="https://github.com/keenranlee"
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
              >
                <GithubIcon size={15} /> <span>GitHub</span>
                <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </div>
          </Reveal>

          <Reveal className="about-card about-card--terminal" delay={0.16}>
            <div className="terminal-wrap">
              <div className="terminal-wrap__head">
                <span className="eyebrow eyebrow--small">
                  {lang === 'yue' ? '試下個終端' : lang === 'zh' ? '试试终端' : 'Try the terminal'}
                </span>
                <a href={href('/blog.html')} className="terminal-wrap__link mono">
                  {t.nav.notes} ↗
                </a>
              </div>
              <Terminal posts={posts} />
            </div>
          </Reveal>
        </div>

        <div className="about-foot mono">
          <span>{t.about.signature.replace('—', '')} / {new Date().getFullYear()}</span>
          <span>{t.about.statusTitle}: {t.about.statusValue}</span>
          <span>{formatDate(profile.created_at, lang)} → NOW</span>
        </div>
      </div>
    </section>
  );
}
