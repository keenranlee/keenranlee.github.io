export type SocialId = 'github' | 'x' | 'bilibili' | 'tiktok' | 'email';

export interface SocialLink {
  id: SocialId;
  label: string;
  handle: string;
  href: string;
  color: string;
}

export const SOCIAL_LINKS: SocialLink[] = [
  {
    id: 'github',
    label: 'GitHub',
    handle: '@keenranlee',
    href: 'https://github.com/keenranlee',
    color: '#f4f1e7',
  },
  {
    id: 'x',
    label: 'X / Twitter',
    handle: '',
    href: '',
    color: '#f4f1e7',
  },
  {
    id: 'bilibili',
    label: 'Bilibili',
    handle: '541864556',
    href: 'https://space.bilibili.com/541864556',
    color: '#FB7299',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    handle: '',
    href: '',
    color: '#25F4EE',
  },
];

export const EMAIL_LINK: SocialLink = {
  id: 'email',
  label: 'Email',
  handle: 'keenranlee@yeah.net',
  href: 'mailto:keenranlee@yeah.net',
  color: '#d8ff63',
};
