import type { CSSProperties, SVGProps } from 'react';
import {
  Camera,
  Link2,
  Mail,
  MessageCircle,
  Send,
  Video,
} from 'lucide-react';
import { GithubIcon } from '@/components/icons';
import type { SocialId, SocialLink } from '@/data/socials';
import { cx } from '@/lib/utils';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

export function XIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M17.53 3H21l-7.19 8.21L22 21h-6.56l-5.13-6.72L4.44 21H1l7.66-8.75L1.5 3H8.2l4.64 6.13L17.53 3Zm-1.14 16h1.92L7.7 4.9H5.64L16.39 19Z" />
    </svg>
  );
}

export function TikTokIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12.53 2.5h3.18c.2 1.76 1.3 3.45 2.95 4.26.73.38 1.55.6 2.37.66v3.9c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z" />
    </svg>
  );
}

export function BilibiliIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true" {...props}>
      <path d="M6.5 4 10 7h4l3.5-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="3" y="7" width="18" height="13" rx="4" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 11v4M16 11v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function SocialIcon({ id, size = 17 }: { id: SocialId; size?: number }) {
  if (id === 'github') return <GithubIcon size={size} />;
  if (id === 'x') return <XIcon size={size} />;
  if (id === 'bilibili') return <BilibiliIcon size={size} />;
  if (id === 'tiktok') return <TikTokIcon size={size} />;
  if (id === 'youtube') return <Video size={size} aria-hidden="true" />;
  if (id === 'instagram') return <Camera size={size} aria-hidden="true" />;
  if (id === 'telegram') return <Send size={size} aria-hidden="true" />;
  if (id === 'discord' || id === 'wechat') return <MessageCircle size={size} aria-hidden="true" />;
  if (id === 'link') return <Link2 size={size} aria-hidden="true" />;
  return <Mail size={size} aria-hidden="true" />;
}

export function SocialIconLink({
  link,
  className,
  size = 15,
}: {
  link: SocialLink;
  className?: string;
  size?: number;
}) {
  const style = { '--social-color': link.color } as CSSProperties;
  const isEmail = link.href.toLowerCase().startsWith('mailto:');
  if (!link.href) {
    return (
      <span
        className={cx('social-icon-btn', 'is-unlinked', className)}
        style={style}
        data-social={link.id}
        title={`${link.label} — link coming soon`}
        aria-label={`${link.label} — link coming soon`}
      >
        <SocialIcon id={link.id} size={size} />
      </span>
    );
  }
  return (
    <a
      className={cx('social-icon-btn', className)}
      style={style}
      data-social={link.id}
      href={link.href}
      target={isEmail ? undefined : '_blank'}
      rel={isEmail ? undefined : 'me noreferrer'}
      title={`${link.label}${link.handle ? ` · ${link.handle}` : ''}`}
      aria-label={`${link.label}${link.handle ? `, ${link.handle}` : ''}`}
    >
      <SocialIcon id={link.id} size={size} />
    </a>
  );
}
