import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  SOCIAL_ICON_OPTIONS,
  type SocialId,
  type SocialLink,
} from '@/data/socials';
import { getSiteConfigData } from '@/lib/backend';

export interface MusicPlaylistConfig {
  id: string;
  url: string;
  name: string;
  note: string;
  visible: boolean;
  cover?: string;
  trackCount?: number;
  creator?: string;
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

export interface SiteConfig {
  version: number;
  updatedAt: string;
  socials: {
    links: SocialConfigItem[];
  };
  music: MusicConfig;
  toys: ToysConfig;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  version: 1,
  updatedAt: new Date(0).toISOString(),
  socials: {
    links: [],
  },
  music: {
    accountName: '',
    accountUrl: '',
    apiUrl: '',
    apiToken: '',
    activePlaylistId: '',
    playlists: [],
  },
  toys: {
    order: [],
    visible: {},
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

export function normalizeSiteConfig(input: unknown): SiteConfig {
  const raw = (input ?? {}) as Partial<SiteConfig> & {
    socials?: Record<string, unknown>;
  };
  const music = (raw.music ?? {}) as Partial<MusicConfig>;
  const defaults = DEFAULT_SITE_CONFIG;

  const socialsRaw = (raw.socials ?? {}) as Record<string, unknown>;
  const used = new Set<string>();
  const links: SocialConfigItem[] = Array.isArray(socialsRaw.links)
    ? socialsRaw.links
        .map((item, index) => normalizeLink(item, index, used))
        .filter((item): item is SocialConfigItem => Boolean(item))
    : [];

  const rawToys = (raw as { toys?: Partial<ToysConfig> }).toys ?? {};
  const order: string[] = Array.isArray(rawToys.order)
    ? Array.from(new Set(rawToys.order.filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))))
    : [];
  const visible: Record<string, boolean> = {};
  for (const id of order) {
    visible[id] = rawToys.visible?.[id] !== false;
  }

  const playlists: MusicPlaylistConfig[] = Array.isArray(music.playlists)
    ? music.playlists
        .filter((item) => item && typeof item.id === 'string')
        .map((item) => {
          const id = String(item.id).trim();
          const playlist: MusicPlaylistConfig = {
            id,
            url:
              typeof item.url === 'string' && item.url.trim()
                ? item.url.trim()
                : `https://music.163.com/#/playlist?id=${id}`,
            name: String(item.name ?? '').trim() || `歌单 ${id}`,
            note: String(item.note ?? '').trim(),
            visible: item.visible !== false,
          };
          if (typeof item.cover === 'string' && item.cover.trim()) playlist.cover = item.cover.trim();
          if (Number.isFinite(Number(item.trackCount)) && Number(item.trackCount) > 0) {
            playlist.trackCount = Math.round(Number(item.trackCount));
          }
          if (typeof item.creator === 'string' && item.creator.trim()) playlist.creator = item.creator.trim();
          return playlist;
        })
        .filter((item) => item.id)
    : [];
  const visiblePlaylists = playlists.filter((item) => item.visible !== false);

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
        typeof music.activePlaylistId === 'string' && visiblePlaylists.some((item) => item.id === music.activePlaylistId)
          ? music.activePlaylistId
          : visiblePlaylists[0]?.id ?? '',
      playlists,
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
    const loadRemote = async () => {
      try {
        const data = await getSiteConfigData();
        if (data && Object.keys(data).length) return data;
      } catch {
        // No local data fallback: the page stays empty if the backend is unreachable.
      }
      return null;
    };

    loadRemote()
      .then((data) => {
        if (!cancelled) setConfig(data ? normalizeSiteConfig(data) : DEFAULT_SITE_CONFIG);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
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
