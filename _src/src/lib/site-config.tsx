import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  EMAIL_LINK,
  SOCIAL_ICON_OPTIONS,
  type SocialId,
  type SocialLink,
} from '@/data/socials';
import { getSiteConfigData } from '@/lib/backend';

export interface MusicPlaylistConfig {
  id: string;
  name: string;
  note: string;
}

export interface MusicConfig {
  accountName: string;
  accountUrl: string;
  apiUrl: string;
  apiToken: string;
  activePlaylistId: string;
  playlists: MusicPlaylistConfig[];
}

export interface SocialConfigItem {
  /** Stable identity. The icon type can repeat, this cannot. */
  key: string;
  icon: SocialId;
  label: string;
  url: string;
  handle: string;
  color: string;
}

export interface ToysConfig {
  order: string[];
  visible: Record<string, boolean>;
}

export const DEFAULT_TOY_ORDER = [
  'minesweeper',
  'music',
  'flappy',
  'game2048',
  'piano',
  'fireworks',
  'beatpad',
  'guestbook',
  'watermelon',
  'planewar',
  'jump',
  'aim',
  'tetris',
];

export interface SiteConfig {
  version: number;
  updatedAt: string;
  socials: {
    links: SocialConfigItem[];
  };
  music: MusicConfig;
  toys: ToysConfig;
}

const DEFAULT_LINKS: SocialConfigItem[] = [
  { key: 'github', icon: 'github', label: 'GitHub', url: 'https://github.com/keenranlee', handle: '@keenranlee', color: '#f4f1e7' },
  { key: 'x', icon: 'x', label: 'X / Twitter', url: 'https://x.com/keenranlee', handle: '@keenranlee', color: '#f4f1e7' },
  { key: 'bilibili', icon: 'bilibili', label: 'Bilibili', url: 'https://space.bilibili.com/541864556', handle: '541864556', color: '#FB7299' },
  { key: 'tiktok', icon: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@keenranlee', handle: '@keenranlee', color: '#25F4EE' },
  { key: 'email', icon: 'email', label: 'Email', url: 'mailto:keenranlee@yeah.net', handle: 'keenranlee@yeah.net', color: '#b8c7e6' },
];

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  version: 1,
  updatedAt: new Date(0).toISOString(),
  socials: {
    links: DEFAULT_LINKS,
  },
  music: {
    accountName: '',
    accountUrl: '',
    apiUrl: '',
    apiToken: '',
    activePlaylistId: '13646500759',
    playlists: [
      { id: '13646500759', name: 'After Hours', note: 'Low light, warm headphones.' },
      { id: '5021640150', name: 'Sleepy Cat', note: 'Soft songs for a slow afternoon.' },
      { id: '17551620926', name: 'English', note: 'Words that sound good at 2am.' },
    ],
  },
  toys: {
    order: DEFAULT_TOY_ORDER,
    visible: Object.fromEntries(DEFAULT_TOY_ORDER.map((id) => [id, true])),
  },
};

const ICON_IDS = new Set(SOCIAL_ICON_OPTIONS.map((option) => option.id));

function defaultColor(icon: SocialId) {
  return SOCIAL_ICON_OPTIONS.find((option) => option.id === icon)?.color ?? '#b8c7e6';
}

function defaultLabel(icon: SocialId) {
  return SOCIAL_ICON_OPTIONS.find((option) => option.id === icon)?.label ?? 'Website';
}

function normalizeEmail(item: SocialConfigItem): SocialConfigItem {
  if (item.icon !== 'email') return item;
  let url = item.url.trim();
  let handle = item.handle.trim();
  if (url && !url.startsWith('mailto:') && url.includes('@')) url = `mailto:${url}`;
  if (!handle && url.startsWith('mailto:')) handle = url.slice('mailto:'.length);
  if (!url && handle) url = `mailto:${handle}`;
  return { ...item, url, handle, label: item.label || 'Email' };
}

function normalizeLink(input: unknown, index: number, usedKeys: Set<string>): SocialConfigItem | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<SocialConfigItem>;
  const icon = ICON_IDS.has(raw.icon as SocialId) ? (raw.icon as SocialId) : 'link';
  const baseKey =
    typeof raw.key === 'string' && raw.key.trim()
      ? raw.key.trim()
      : `${icon}-${index + 1}`;
  let key = baseKey;
  let suffix = 2;
  while (usedKeys.has(key)) key = `${baseKey}-${suffix++}`;
  usedKeys.add(key);

  const item: SocialConfigItem = {
    key,
    icon,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : defaultLabel(icon),
    url: typeof raw.url === 'string' ? raw.url.trim() : '',
    handle: typeof raw.handle === 'string' ? raw.handle.trim() : '',
    color:
      typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim() : defaultColor(icon),
  };
  return normalizeEmail(item);
}

function legacyLinks(raw: Record<string, unknown>): SocialConfigItem[] {
  const links: SocialConfigItem[] = [];
  const legacyOrder: SocialId[] = ['github', 'x', 'bilibili', 'tiktok'];
  for (const icon of legacyOrder) {
    const entry = raw[icon];
    if (!entry || typeof entry !== 'object') continue;
    const channel = entry as { url?: unknown; handle?: unknown };
    links.push({
      key: icon,
      icon,
      label: defaultLabel(icon),
      url: typeof channel.url === 'string' ? channel.url.trim() : '',
      handle: typeof channel.handle === 'string' ? channel.handle.trim() : '',
      color: defaultColor(icon),
    });
  }
  const email =
    typeof raw.email === 'string' && raw.email.trim()
      ? raw.email.trim()
      : EMAIL_LINK.handle;
  links.push({
    key: 'email',
    icon: 'email',
    label: 'Email',
    url: `mailto:${email}`,
    handle: email,
    color: defaultColor('email'),
  });
  return links;
}

export function normalizeSiteConfig(input: unknown): SiteConfig {
  const raw = (input ?? {}) as Partial<SiteConfig> & {
    socials?: Record<string, unknown>;
  };
  const music = (raw.music ?? {}) as Partial<MusicConfig>;
  const defaults = DEFAULT_SITE_CONFIG;

  const socialsRaw = (raw.socials ?? {}) as Record<string, unknown>;
  const used = new Set<string>();
  let links: SocialConfigItem[];

  if (Array.isArray(socialsRaw.links)) {
    links = socialsRaw.links
      .map((item, index) => normalizeLink(item, index, used))
      .filter((item): item is SocialConfigItem => Boolean(item));
  } else {
    links = legacyLinks(socialsRaw).map((item, index) => normalizeLink(item, index, used)!);
  }

  const rawToys = (raw as { toys?: Partial<ToysConfig> }).toys ?? {};
  const order = Array.isArray(rawToys.order)
    ? Array.from(
        new Set(
          rawToys.order.filter(
            (id): id is string => typeof id === 'string' && DEFAULT_TOY_ORDER.includes(id),
          ),
        ),
      )
    : [...DEFAULT_TOY_ORDER];
  for (const id of DEFAULT_TOY_ORDER) {
    if (!order.includes(id)) order.push(id);
  }
  const visible: Record<string, boolean> = {};
  for (const id of order) {
    visible[id] = rawToys.visible?.[id] !== false;
  }

  const playlists = Array.isArray(music.playlists)
    ? music.playlists
        .filter((item) => item && typeof item.id === 'string')
        .map((item) => ({
          id: String(item.id).trim(),
          name: String(item.name ?? 'Untitled playlist').trim(),
          note: String(item.note ?? '').trim(),
        }))
        .filter((item) => item.id)
    : defaults.music.playlists;

  return {
    version: typeof raw.version === 'number' ? raw.version : defaults.version,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : defaults.updatedAt,
    socials: { links },
    music: {
      accountName:
        typeof music.accountName === 'string' ? music.accountName.trim() : defaults.music.accountName,
      accountUrl:
        typeof music.accountUrl === 'string' ? music.accountUrl.trim() : defaults.music.accountUrl,
      apiUrl: typeof music.apiUrl === 'string' ? music.apiUrl.trim() : defaults.music.apiUrl,
      apiToken: typeof music.apiToken === 'string' ? music.apiToken.trim() : defaults.music.apiToken,
      activePlaylistId:
        typeof music.activePlaylistId === 'string' && playlists.some((item) => item.id === music.activePlaylistId)
          ? music.activePlaylistId
          : playlists[0]?.id ?? '',
      playlists: playlists.length ? playlists : defaults.music.playlists,
    },
    toys: {
      order,
      visible,
    },
  };
}

interface SiteConfigValue {
  config: SiteConfig;
  loading: boolean;
}

const SiteConfigContext = createContext<SiteConfigValue>({
  config: DEFAULT_SITE_CONFIG,
  loading: false,
});

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);

    const loadRemote = async () => {
      try {
        const data = await getSiteConfigData();
        if (data && Object.keys(data).length) return data;
      } catch {
        // Backend not configured yet; use the public fallback.
      }
      const response = await fetch(`/site.json?v=${Date.now()}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('site.json unavailable');
      return response.json();
    };

    loadRemote()
      .then((data) => {
        if (!cancelled) setConfig(normalizeSiteConfig(data));
      })
      .catch(() => {
        if (!cancelled) setConfig(DEFAULT_SITE_CONFIG);
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const value = useMemo(() => ({ config, loading }), [config, loading]);

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}

export function socialLinksFromConfig(config: SiteConfig): SocialLink[] {
  return config.socials.links.map((item) => ({
    key: item.key,
    id: item.icon,
    label: item.label,
    handle: item.handle,
    href: item.url,
    color: item.color,
  }));
}

export function emailLinkFromConfig(config: SiteConfig): SocialLink | undefined {
  const item = config.socials.links.find((link) => link.icon === 'email');
  if (!item) return undefined;
  const address = item.handle || item.url.replace(/^mailto:/i, '');
  if (!address && !item.url) return undefined;
  return {
    key: item.key,
    id: 'email',
    label: item.label || 'Email',
    handle: address,
    href: item.url || `mailto:${address}`,
    color: item.color,
  };
}

export function useSocialLinks() {
  const { config } = useSiteConfig();
  const links = useMemo(() => socialLinksFromConfig(config), [config]);
  const email = useMemo(() => emailLinkFromConfig(config), [config]);
  return { links, email };
}

export type { SocialId, SocialLink };
