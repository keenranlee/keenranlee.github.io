import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Command, Menu, X } from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { useI18n } from '@/i18n';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { BrandMark } from '@/components/BrandMark';
import { MusicJumpButton } from '@/components/MusicJumpButton';
import { ThemeToggle } from '@/components/ThemeToggle';
import { cx } from '@/lib/utils';
import { handleHashLink } from '@/lib/scroll';

type PageKind = 'home' | 'blog';

export function SiteNav({ page = 'home' }: { page?: PageKind }) {
  const { t, href } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 28);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const sections = [
    { key: 'about', label: t.nav.about, hash: '#about', index: '01' },
    { key: 'journey', label: t.nav.journey, hash: '#journey', index: '02' },
    { key: 'work', label: t.nav.work, hash: '#work', index: '03' },
    { key: 'toys', label: t.nav.toys, hash: '#toys', index: '04' },
    { key: 'notes', label: t.nav.notes, path: '/blog.html', index: '05' },
    { key: 'contact', label: t.nav.contact, hash: '#contact', index: '06' },
  ];

  const onAnchor = (event: React.MouseEvent<HTMLAnchorElement>, hash: string) => {
    if (page === 'home') handleHashLink(event, hash);
  };

  const openCommand = () => window.dispatchEvent(new Event('keenran:open-command'));

  return (
    <>
      <a className="skip-link" href="#main">
        {t.nav.skip}
      </a>
      <div className="page-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <header className={cx('site-header', scrolled && 'is-scrolled')}>
        <div className="site-header__inner">
          <div className="site-header__left">
            <MusicJumpButton />
            <a
              className="brand"
              href={href('/')}
              aria-label={`${t.hero.name} — ${t.nav.home}`}
            >
              <span className="brand__avatar">
                <img
                  src={avatarFailed ? '/avatar.jpg' : 'https://github.com/keenranlee.png?size=128'}
                  alt={t.hero.avatarAlt}
                  width="44"
                  height="44"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                />
                <span className="brand__status" aria-hidden="true" />
              </span>
              <span className="brand__text">
                <span className="brand__name">
                  KEENRAN LEE <em>/ {t.hero.name}</em>
                </span>
                <span className="brand__sub">{t.hero.role}</span>
              </span>
            </a>
          </div>

          <nav className="desktop-nav" aria-label={t.nav.home}>
            {sections.map((item) =>
              item.hash ? (
                <a
                  key={item.key}
                  href={page === 'home' ? item.hash : href(`/${item.hash}`)}
                  onClick={(event) => onAnchor(event, item.hash!)}
                  className="nav-link"
                >
                  <span className="nav-link__dot" aria-hidden="true" />
                  {item.label}
                </a>
              ) : (
                <a
                  key={item.key}
                  href={href(item.path!)}
                  className={cx('nav-link', page === 'blog' && 'is-active')}
                  aria-current={page === 'blog' ? 'page' : undefined}
                >
                  <span className="nav-link__dot" aria-hidden="true" />
                  {item.label}
                </a>
              ),
            )}
          </nav>

          <div className="site-header__controls">
            <button
              type="button"
              className="cmd-trigger"
              onClick={openCommand}
              aria-label={t.command.open}
              title={`${t.command.open} (⌘K)`}
            >
              <Command size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="cmd-trigger__keys">
                <kbd>⌘</kbd>
                <kbd>K</kbd>
              </span>
            </button>
            <ThemeToggle />
            <LanguageSwitch />
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setMenuOpen(true)}
              aria-label={t.nav.menu}
              aria-expanded={menuOpen}
            >
              <Menu size={20} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="mobile-menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.menu}
          >
            <div className="mobile-menu__glow" aria-hidden="true" />
            <div className="mobile-menu__top">
              <span className="mono">KEENRAN LEE / {t.hero.name}</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setMenuOpen(false)}
                aria-label={t.nav.close}
              >
                <X size={22} strokeWidth={1.6} />
              </button>
            </div>
            <nav className="mobile-menu__nav" aria-label={t.nav.menu}>
              {sections.map((item, index) => (
                <motion.a
                  key={item.key}
                  href={
                    item.hash
                      ? page === 'home'
                        ? item.hash
                        : href(`/${item.hash}`)
                      : href(item.path!)
                  }
                  onClick={(event) => {
                    if (item.hash && page === 'home') onAnchor(event, item.hash);
                    setMenuOpen(false);
                  }}
                  initial={{ opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.06 * index + 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="mobile-menu__index mono">{item.index}</span>
                  <span>{item.label}</span>
                  <span className="mobile-menu__arrow" aria-hidden="true">
                    ↗
                  </span>
                </motion.a>
              ))}
            </nav>
            <div className="mobile-menu__bottom">
              <div className="mobile-menu__controls">
                <LanguageSwitch />
                <ThemeToggle />
              </div>
              <a className="mobile-menu__github" href="https://github.com/keenranlee" target="_blank" rel="noreferrer">
                <GithubIcon size={16} /> GitHub <span>↗</span>
              </a>
            </div>
            <BrandMark className="mobile-menu__mark" />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
