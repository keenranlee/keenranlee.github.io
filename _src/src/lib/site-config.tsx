import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { EMAIL_LINK, SOCIAL_LINKS, type SocialLink, type SocialId } from '@/data/socials';

export type ChannelKey = 'github' | 'x' | 'bilibili' | 'tiktok';

export interface ChannelConfig {
  url: string;
  handle: string;
}

export interface MusicPlaylistConfig {
  id: string;
  name: string;
  note: string;
}

export interface MusicConfig {
  accountName: string;
  accountUrl: string;
  activePlaylistId: string;
  playlists: MusicPlaylistConfig[];
}

export interface SiteConfig {
  version: number;
  updatedAt: string;
  socials: Record<ChannelKey, ChannelConfig> & { email: string };
  music: MusicConfig;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  version: 1,
  updatedAt: new Date(0).toISOString(),
  socials: {
    github: { url: 'https://github.com/keenranlee', handle: '@keenranlee' },
    x: { url: '', handle: '' },
    bilibili: { url: 'https://space.bilibili.com/541864556', handle: '541864556' },
    tiktok: { url: '', handle: '' },
    email: 'keenranlee@yeah.net',
  },
  music: {
    accountName: '',
    accountUrl: '',
    activePlaylistId: '13646500759',
    playlists: [
      { id: '13646500759', name: 'After Hours', note: 'Low light, warm headphones.' },
      { id: '5021640150', name: 'Sleepy Cat', note: 'Soft songs for a slow afternoon.' },
      { id: '17551620926', name: 'English', note: 'Words that sound good at 2am.' },
    ],
  },
};

export function normalizeSiteConfig(input: unknown): SiteConfig {
  const raw = (input ?? {}) as Partial<SiteConfig>;
  const socials = (raw.socials ?? {}) as Partial<SiteConfig['socials']>;
  const music = (raw.music ?? {}) as Partial<MusicConfig>;
  const defaults = DEFAULT_SITE_CONFIG;

  const channel = (key: ChannelKey): ChannelConfig => ({
    url: typeof socials[key]?.url === 'string' ? socials[key]!.url.trim() : defaults.socials[key].url,
    handle:
      typeof socials[key]?.handle === 'string' ? socials[key]!.handle.trim() : defaults.socials[key].handle,
  });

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
    socials: {
      github: channel('github'),
      x: channel('x'),
      bilibili: channel('bilibili'),
      tiktok: channel('tiktok'),
      email:
        typeof socials.email === 'string' && socials.email.trim()
          ? socials.email.trim()
          : defaults.socials.email,
    },
    music: {
      accountName:
        typeof music.accountName === 'string' ? music.accountName.trim() : defaults.music.accountName,
      accountUrl:
        typeof music.accountUrl === 'string' ? music.accountUrl.trim() : defaults.music.accountUrl,
      activePlaylistId:
        typeof music.activePlaylistId === 'string' && playlists.some((item) => item.id === music.activePlaylistId)
          ? music.activePlaylistId
          : playlists[0]?.id ?? '',
      playlists: playlists.length ? playlists : defaults.music.playlists,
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
    const timer = window.setTimeout(() => controller.abort(), 5000);
    fetch(`/site.json?v=${Date.now()}`, { cache: 'no-store', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('site.json unavailable');
        return response.json();
      })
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
  return SOCIAL_LINKS.map((base) => {
    if (base.id === 'email') return base;
    const channel = config.socials[base.id as ChannelKey];
    return {
      ...base,
      href: channel?.url ?? '',
      handle: channel?.handle ?? '',
    };
  });
}

export function emailLinkFromConfig(config: SiteConfig): SocialLink {
  const address = config.socials.email || EMAIL_LINK.handle;
  return {
    ...EMAIL_LINK,
    handle: address,
    href: `mailto:${address}`,
  };
}

export function useSocialLinks() {
  const { config } = useSiteConfig();
  const links = useMemo(() => socialLinksFromConfig(config), [config]);
  const email = useMemo(() => emailLinkFromConfig(config), [config]);
  return { links, email };
}

export type { SocialId };
