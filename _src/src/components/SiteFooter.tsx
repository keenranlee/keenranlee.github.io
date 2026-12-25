import { useEffect, useRef } from 'react';
import { ArrowUp, ArrowUpRight } from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import { BrandMark } from '@/components/BrandMark';
import { SocialIconLink } from '@/components/SocialIcons';
import { useSocialLinks } from '@/lib/site-config';
import { useI18n } from '@/i18n';
import { showToast } from '@/lib/toast';
import { scrollToHash } from '@/lib/scroll';
import { adminEntryHref } from '@/lib/domains';

export function SiteFooter() {
  const { t, href } = useI18n();
  const { links: socialLinks } = useSocialLinks();
  const clicks = useRef<{ count: number; last: number }>({ count: 0, last: 0 });

  useEffect(() => {
    let timer = 0;
    const openStudio = () => {
      showToast('Access granted. Opening the studio…');
      timer = window.setTimeout(() => {
        window.location.href = adminEntryHref();
      }, 700);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openStudio();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, []);

  const onSecret = () => {
    const now = Date.now();
    if (now - clicks.current.last > 2600) clicks.current.count = 0;
    clicks.current.count += 1;
    clicks.current.last = now;
    if (clicks.current.count >= 5) {
      clicks.current.count = 0;
      showToast('Access granted. Opening the studio…');
      window.setTimeout(() => {
        window.location.href = adminEntryHref();
      }, 700);
    }
  };

  return (
    <footer className="site-footer">
      <div className="site-footer__top container">
        <div className="site-footer__title">
          <a className="site-footer__wordmark" href={href('/')} aria-label="Keenran Lee — home">
            <BrandMark />
          </a>
          <div className="site-footer__socials" aria-label="Social channels">
            {socialLinks.map((link) => (
              <SocialIconLink key={link.key} link={link} size={17} />
            ))}
          </div>
        </div>
        <div className="site-footer__meta">
          <span className="mono">© {new Date().getFullYear()} KEENRAN LEE</span>
          <span className="mono">GUANGDONG / UTC+8 / WWW</span>
        </div>
      </div>

      <div className="site-footer__grid container">
        <div className="site-footer__brand">
          <p className="site-footer__tagline">{t.footer.tagline}</p>
          <p className="site-footer__names mono">Keenran Lee · 李键宏 · 李鍵宏</p>
          <a
            className="site-footer__github"
            href="https://github.com/keenranlee"
            target="_blank"
            rel="noreferrer"
          >
            <GithubIcon size={15} />
            <span>github.com/keenranlee</span>
            <ArrowUpRight size={13} className="site-footer__ext" aria-hidden="true" />
          </a>
        </div>

        <div className="site-footer__nav">
          <span className="eyebrow eyebrow--small">{t.footer.sitemap}</span>
          <div className="site-footer__links">
            <a href={href('/')}>{t.nav.home}</a>
            <a href={href('/#about')}>{t.nav.about}</a>
            <a href={href('/#journey')}>{t.nav.journey}</a>
            <a href={href('/#work')}>{t.nav.work}</a>
            <a href={href('/#toys')}>{t.nav.toys}</a>
            <a href={href('/blog.html')}>{t.nav.notes}</a>
            <a href={href('/#contact')}>{t.nav.contact}</a>
          </div>
        </div>

        <div className="site-footer__nav">
          <span className="eyebrow eyebrow--small">{t.footer.elsewhere}</span>
          <div className="site-footer__links">
            {socialLinks
              .filter((link) => link.href)
              .map((link) => {
                const mail = link.href.toLowerCase().startsWith('mailto:');
                return (
                  <a
                    key={link.key}
                    href={link.href}
                    target={mail ? undefined : '_blank'}
                    rel={mail ? undefined : 'noreferrer'}
                  >
                    {link.label} ↗
                  </a>
                );
              })}
            <a href={href('/blog.html')}>{t.nav.notes} ↗</a>
          </div>
        </div>

        <div className="site-footer__status">
          <span className="site-footer__status-dot status-dot" aria-hidden="true" />
          <div>
            <span className="mono">SYSTEM STATUS</span>
            <strong>ONLINE / CURIOUS</strong>
          </div>
          <span className="site-footer__time mono">{new Date().getFullYear()} — V2.0</span>
        </div>
      </div>

      <div className="site-footer__bottom container">
        <span>
          <button type="button" className="secret-trigger" onClick={onSecret} aria-label="Keenran Lee copyright">
            ©
          </button>{' '}
          {new Date().getFullYear()} Keenran Lee. {t.footer.rights}
        </span>
        <span className="site-footer__built mono">{t.common.madeWith}</span>
        <button type="button" className="site-footer__back mono" onClick={() => scrollToHash('#top')}>
          {t.footer.backToTop} <ArrowUp size={12} aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
