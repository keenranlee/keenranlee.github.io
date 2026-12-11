import { ArrowUpRight, Check, Copy, Mail } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useI18n } from '@/i18n';
import { useLocalTime } from '@/lib/hooks';
import { copyText } from '@/lib/utils';
import { showToast } from '@/lib/toast';
import { Magnetic } from '@/components/Magnetic';
import { Reveal } from '@/components/Reveal';
import { SocialIconLink } from '@/components/SocialIcons';
import { BrandMark } from '@/components/BrandMark';
import { useSocialLinks } from '@/lib/site-config';

export function Contact() {
  const { t } = useI18n();
  const { links: socialLinks, email: emailLink } = useSocialLinks();
  const { time, zone } = useLocalTime();
  const [copied, setCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  const handleCopy = async () => {
    await copyText('keenranlee');
    setCopied(true);
    showToast(t.contact.copied);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const copyEmail = async () => {
    if (!emailLink) return;
    await copyText(emailLink.handle);
    setEmailCopied(true);
    showToast(t.contact.emailCopied);
    window.setTimeout(() => setEmailCopied(false), 1800);
  };

  return (
    <section className="contact section" id="contact">
      <div className="contact__glow contact__glow--one" aria-hidden="true" />
      <div className="contact__glow contact__glow--two" aria-hidden="true" />
      <div className="container">
        <div className="contact__top">
          <Reveal>
            <span className="eyebrow">{t.contact.eyebrow}</span>
          </Reveal>
          <Reveal delay={0.04}>
            <span className="contact__availability mono">
              <span className="status-dot" aria-hidden="true" />
              {t.contact.availability}
            </span>
          </Reveal>
        </div>

        <div className="contact__grid">
          <div className="contact__main">
            <Reveal>
              <h2 className="contact__title">
                {t.contact.title.split(t.contact.accent)[0]}
                <span className="contact__title-accent serif">{t.contact.accent}</span>
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <p className="contact__intro">{t.contact.intro}</p>
            </Reveal>
            <Reveal delay={0.12} className="contact__actions">
              {emailLink && (
                <Magnetic>
                  <a className="btn btn--solid btn--large" href={emailLink.href}>
                    {t.contact.cta}
                    <span className="btn__icon">
                      <ArrowUpRight size={17} aria-hidden="true" />
                    </span>
                  </a>
                </Magnetic>
              )}
              <button type="button" className="btn btn--ghost" onClick={handleCopy}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? t.contact.copied : t.contact.handle}
              </button>
            </Reveal>
            <Reveal delay={0.16} className="contact__time mono">
              <span>{time}</span>
              <span className="contact__time-zone">{zone}</span>
              <span className="contact__time-label">{t.about.localTime}</span>
            </Reveal>
          </div>

          <Reveal delay={0.08} className="contact__aside">
            <div className="contact__stamp">
              <svg viewBox="0 0 180 180" aria-hidden="true">
                <defs>
                  <path id="contact-stamp-path" d="M90,90 m-68,0 a68,68 0 1,1 136,0 a68,68 0 1,1 -136,0" />
                </defs>
                <text>
                  <textPath href="#contact-stamp-path" startOffset="0%">
                    {t.contact.stamp}
                  </textPath>
                </text>
              </svg>
              <BrandMark className="contact__stamp-core" />
            </div>

            <div className="contact__nameplate">
              <span className="eyebrow eyebrow--small">{t.contact.socialsTitle}</span>
              <div className="contact__name">
                Keenran Lee <span>/ {t.hero.name}</span>
              </div>
              <div className="contact__icon-row" aria-label="Social channels">
                {socialLinks.map((link) => (
                  <SocialIconLink key={link.key} link={link} size={18} />
                ))}
              </div>
            </div>

            {emailLink && (
              <div className="email-channel" style={{ '--social-color': emailLink.color } as CSSProperties}>
                <a className="email-channel__main" href={emailLink.href}>
                  <span className="email-channel__icon">
                    <Mail size={16} aria-hidden="true" />
                  </span>
                  <span className="email-channel__meta">
                    <span className="mono">EMAIL / DIRECT</span>
                    <strong>{emailLink.handle}</strong>
                  </span>
                </a>
                <button type="button" className="email-channel__copy" onClick={copyEmail} aria-label={t.contact.emailCopied}>
                  {emailCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                </button>
              </div>
            )}
            <p className="contact__note mono">{t.contact.response}</p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
