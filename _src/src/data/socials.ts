export type SocialId =
  | 'github'
  | 'x'
  | 'bilibili'
  | 'tiktok'
  | 'email'
  | 'link'
  | 'youtube'
  | 'instagram'
  | 'telegram'
  | 'discord'
  | 'wechat';

export interface SocialLink {
  /** Stable key used by React and the editor. */
  key: string;
  /** Icon family, not necessarily unique. */
  id: SocialId;
  label: string;
  handle: string;
  href: string;
  color: string;
}

export interface SocialIconOption {
  id: SocialId;
  label: string;
  color: string;
}

export const SOCIAL_ICON_OPTIONS: SocialIconOption[] = [
  { id: 'github', label: 'GitHub', color: '#f4f1e7' },
  { id: 'x', label: 'X / Twitter', color: '#f4f1e7' },
  { id: 'bilibili', label: 'Bilibili', color: '#FB7299' },
  { id: 'tiktok', label: 'TikTok', color: '#25F4EE' },
  { id: 'email', label: 'Email', color: '#b8c7e6' },
  { id: 'link', label: 'Website / link', color: '#b8c7e6' },
  { id: 'youtube', label: 'YouTube', color: '#ff6b6b' },
  { id: 'instagram', label: 'Instagram', color: '#e39ab5' },
  { id: 'telegram', label: 'Telegram', color: '#8fc7e8' },
  { id: 'discord', label: 'Discord', color: '#a9b4e8' },
  { id: 'wechat', label: 'WeChat', color: '#9ed6a8' },
];

export const SOCIAL_LINKS: SocialLink[] = [
  {
    key: 'github',
    id: 'github',
    label: 'GitHub',
    handle: '@keenranlee',
    href: 'https://github.com/keenranlee',
    color: '#f4f1e7',
  },
  {
    key: 'x',
    id: 'x',
    label: 'X / Twitter',
    handle: '@keenranlee',
    href: 'https://x.com/keenranlee',
    color: '#f4f1e7',
  },
  {
    key: 'bilibili',
    id: 'bilibili',
    label: 'Bilibili',
    handle: '541864556',
    href: 'https://space.bilibili.com/541864556',
    color: '#FB7299',
  },
  {
    key: 'tiktok',
    id: 'tiktok',
    label: 'TikTok',
    handle: '@keenranlee',
    href: 'https://www.tiktok.com/@keenranlee',
    color: '#25F4EE',
  },
];

export const EMAIL_LINK: SocialLink = {
  key: 'email',
  id: 'email',
  label: 'Email',
  handle: 'keenranlee@yeah.net',
  href: 'mailto:keenranlee@yeah.net',
  color: '#b8c7e6',
};
