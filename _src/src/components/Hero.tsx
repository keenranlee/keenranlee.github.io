import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, BookOpen, Sparkles } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { AuroraCanvas } from '@/components/AuroraCanvas';
import { Magnetic } from '@/components/Magnetic';
import { SocialIconLink } from '@/components/SocialIcons';
import { useSocialLinks } from '@/lib/site-config';
import { handleHashLink } from '@/lib/scroll';
import { cx } from '@/lib/utils';

interface HeroProps {
  ready: boolean;
}

export function Hero({ ready }: HeroProps) {
  const { t, lang, href } = useI18n();
  const { theme } = useTheme();
  const reduce = useReducedMotion();
  const { links: socialLinks, email: emailLink } = useSocialLinks();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const sceneRef = useRef<HTMLDivElement>(null);

  const lines = t.hero.title;
  const accent = t.hero.accent;
  const accentLine = lines.findIndex((line) => line.includes(accent));

  const container = {
    hidden: {},
    show: { transition: { staggerChildren: 0.085, delayChildren: 0.15 } },
  };
  const line = {
    hidden: { y: '115%', rotate: 2.2, opacity: 0 },
    show: {
      y: '0%',
      rotate: 0,
      opacity: 1,
      transition: { duration: 1, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      <AuroraCanvas theme={theme} />
      <div className="hero__vignette" aria-hidden="true" />
      <div className="hero__container container">
        <div className="hero__copy">
          <motion.p
            className="hero__kicker mono"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.7, delay: 0.25 }}
          >
            <span className="status-dot" aria-hidden="true" />
            {t.hero.kicker}
          </motion.p>

          <motion.h1
            className={cx('hero__title', lang !== 'en' && 'is-cjk')}
            id="hero-title"
            variants={container}
            initial="hidden"
            animate={ready ? 'show' : 'hidden'}
          >
            {lines.map((text, index) => {
              const accentAt = index === accentLine ? text.indexOf(accent) : -1;
              const hasAccent = accentAt >= 0;
              return (
                <span className="hero__title-line" key={`${lang}-${index}`}>
                  <motion.span
                    className="hero__title-inner"
                    variants={reduce ? undefined : line}
                  >
                    {hasAccent ? (
                      <>
                        {text.slice(0, accentAt)}
                        <span className="hero__title-accent">{accent}</span>
                        {text.slice(accentAt + accent.length)}
                        <span className="hero__title-spark" aria-hidden="true">
                          <Sparkles size={22} strokeWidth={1.4} />
                        </span>
                      </>
                    ) : (
                      text
                    )}
                  </motion.span>
                </span>
              );
            })}
          </motion.h1>

          <motion.p
            className="hero__intro"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.8, delay: 0.58, ease: [0.22, 1, 0.36, 1] }}
          >
            {t.hero.intro}
          </motion.p>

          <motion.div
            className="hero__actions"
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.8, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <Magnetic>
              <a
                className="btn btn--solid"
                href="#work"
                onClick={(event) => handleHashLink(event, '#work')}
              >
                <span>{t.hero.primaryCta}</span>
                <span className="btn__icon">
                  <ArrowUpRight size={16} strokeWidth={1.9} aria-hidden="true" />
                </span>
              </a>
            </Magnetic>
            <Magnetic>
              <a className="btn btn--ghost" href={href('/blog.html')}>
                <BookOpen size={15} strokeWidth={1.7} aria-hidden="true" />
                <span>{t.hero.secondaryCta}</span>
              </a>
            </Magnetic>
          </motion.div>

          <motion.div
            className="hero__meta mono"
            initial={reduce ? false : { opacity: 0 }}
            animate={ready ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.8, delay: 0.9 }}
          >
            <span className="hero__meta-item">
              <span className="status-dot status-dot--small" aria-hidden="true" />
              {t.hero.status}
            </span>
            <span className="hero__meta-divider" aria-hidden="true" />
            <span>{t.hero.note}</span>
          </motion.div>
        </div>

        <motion.div
          ref={sceneRef}
          className="hero__portrait-scene"
          initial={reduce ? false : { opacity: 0, scale: 0.94 }}
          animate={ready ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.94 }}
          transition={{ duration: 1.2, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          onPointerMove={(event) => {
            if (reduce || window.matchMedia('(pointer: coarse)').matches) return;
            const scene = sceneRef.current;
            if (!scene) return;
            const rect = scene.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width - 0.5;
            const y = (event.clientY - rect.top) / rect.height - 0.5;
            scene.style.setProperty('--portrait-x', `${x * 16}px`);
            scene.style.setProperty('--portrait-y', `${y * 16}px`);
            scene.style.setProperty('--portrait-rx', `${-y * 6}deg`);
            scene.style.setProperty('--portrait-ry', `${x * 6}deg`);
          }}
          onPointerLeave={() => {
            const scene = sceneRef.current;
            if (!scene) return;
            scene.style.setProperty('--portrait-x', '0px');
            scene.style.setProperty('--portrait-y', '0px');
            scene.style.setProperty('--portrait-rx', '0deg');
            scene.style.setProperty('--portrait-ry', '0deg');
          }}
        >
          <div className="portrait-orbit" aria-hidden="true">
            <svg viewBox="0 0 320 320">
              <defs>
                <path
                  id="portrait-orbit-path"
                  d="M160,160 m-137,0 a137,137 0 1,1 274,0 a137,137 0 1,1 -274,0"
                />
              </defs>
              <text>
                <textPath href="#portrait-orbit-path" startOffset="0%">
                  {t.hero.orbit.repeat(2)}
                </textPath>
              </text>
            </svg>
          </div>

          <div className="portrait-halo" aria-hidden="true" />
          <div className="portrait">
            <div className="portrait__frame">
              <div className="portrait__inside">
                <img
                  src={avatarFailed ? '/avatar.jpg' : 'https://github.com/keenranlee.png?size=640'}
                  alt={t.hero.avatarAlt}
                  width="440"
                  height="440"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
              </div>
            </div>
            <div className="portrait__corner portrait__corner--tl" aria-hidden="true" />
            <div className="portrait__corner portrait__corner--br" aria-hidden="true" />
            <div className="portrait__label">
              <span className="portrait__label-name">{t.hero.name}</span>
              <span className="portrait__label-role mono">KEENRAN LEE · {t.hero.role}</span>
              <div className="portrait__socials" aria-label="Social links">
                {socialLinks.map((link) => (
                  <SocialIconLink key={link.id} link={link} className="social-icon-btn--sm" size={15} />
                ))}
                <SocialIconLink link={emailLink} className="social-icon-btn--sm" size={15} />
              </div>
            </div>
          </div>

          <div className="portrait-chips" aria-hidden="true">
            {t.hero.chips.map((chip, index) => (
              <span className={`portrait-chip portrait-chip--${index + 1}`} key={chip}>
                <span className="portrait-chip__dot" />
                {chip}
              </span>
            ))}
          </div>

          <div className="portrait-stamp" aria-hidden="true">
            <span>HK?</span>
            <span className="portrait-stamp__line" />
            <span>UTC+8</span>
          </div>
        </motion.div>
      </div>

      <a
        className="hero__scroll mono"
        href="#about"
        onClick={(event) => handleHashLink(event, '#about')}
      >
        <span className="hero__scroll-line" aria-hidden="true" />
        <span>{t.hero.scroll}</span>
        <ArrowDown size={13} aria-hidden="true" />
      </a>

      <div className="hero__corner mono" aria-hidden="true">
        <span>PORTFOLIO / 2026</span>
        <span>SCROLL TO EXPLORE</span>
      </div>
    </section>
  );
}
