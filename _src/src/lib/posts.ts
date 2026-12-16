import type {
  Lang,
  Post,
  PostIndex,
  PostTranslation,
  ResolvedTranslation,
} from '@/types';
import { readingTime, safeViewName } from '@/lib/utils';
import { getPostsData } from '@/lib/backend';
import type { CSSProperties } from 'react';

const CACHE_KEY = 'keenran-posts-cache-v1';
const CACHE_TTL = 1000 * 60 * 4;
const LIVE_URL = '/posts.json';
const DEV_URL =
  'https://raw.githubusercontent.com/keenranlee/keenranlee.github.io/main/posts.json';
const SEED_URL = '/seed-posts.json';

const EMPTY: PostIndex = { version: 1, updatedAt: new Date(0).toISOString(), posts: [] };

function isPost(value: unknown): value is Post {
  if (!value || typeof value !== 'object') return false;
  const post = value as Partial<Post>;
  return Boolean(
    typeof post.slug === 'string' &&
      typeof post.date === 'string' &&
      Array.isArray(post.tags) &&
      post.translations &&
      typeof post.translations === 'object',
  );
}

export function normalizePostsData(data: unknown): PostIndex | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as Partial<PostIndex> & { posts?: unknown[] };
  if (!Array.isArray(raw.posts)) return null;
  const posts = raw.posts
    .filter(isPost)
    .filter((post) => post.translations.en || post.translations.yue || post.translations.zh);
  return {
    version: typeof raw.version === 'number' ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    posts: posts.sort((a, b) => +new Date(b.date) - +new Date(a.date)),
  };
}

async function request(url: string, timeout = 7000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    window.clearTimeout(timer);
  }
}

function readCache(): { at: number; data: PostIndex } | null {
  try {
    const value = localStorage.getItem(CACHE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as { at: number; data: PostIndex };
    if (!parsed?.data?.posts) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(data: PostIndex) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // quota or private mode
  }
}

export async function loadPosts(options: { force?: boolean } = {}): Promise<PostIndex> {
  const cached = readCache();
  if (!options.force && cached && Date.now() - cached.at < CACHE_TTL) return cached.data;

  try {
    const data = normalizePostsData(await getPostsData());
    if (data) {
      writeCache(data);
      return data;
    }
  } catch {
    // Backend not configured yet; fall back to the public copy.
  }

  const isDev = import.meta.env.DEV;
  const liveUrl = isDev ? `${DEV_URL}?t=${Date.now()}` : `${LIVE_URL}?v=${Date.now()}`;

  try {
    const data = normalizePostsData(await request(liveUrl));
    if (data) {
      writeCache(data);
      return data;
    }
  } catch {
    // fall through to seed
  }

  try {
    const data = normalizePostsData(await request(SEED_URL));
    if (data) {
      writeCache(data);
      return data;
    }
  } catch {
    // fall through to cached data
  }

  if (cached) return cached.data;
  return EMPTY;
}

const ALL_LANGS: Lang[] = ['en', 'yue', 'zh'];

const FALLBACK_ORDER: Record<Lang, Lang[]> = {
  en: ['en', 'yue', 'zh'],
  yue: ['yue', 'zh', 'en'],
  zh: ['zh', 'yue', 'en'],
};

export function availableLangs(post: Post): Lang[] {
  return ALL_LANGS.filter((lang) => {
    const translation = post.translations[lang];
    return Boolean(translation?.title?.trim() || translation?.content?.trim());
  });
}

export function getTranslation(post: Post, lang: Lang): ResolvedTranslation {
  const ordered = FALLBACK_ORDER[lang];
  const chosen = ordered.find((code) => {
    const translation = post.translations[code];
    return Boolean(translation?.content?.trim() || translation?.title?.trim());
  }) ?? 'en';
  const translation = post.translations[chosen];
  return {
    title: translation?.title || 'Untitled',
    excerpt: translation?.excerpt || '',
    content: translation?.content || '',
    lang: chosen,
    fallback: chosen !== lang,
    otherLang: availableLangs(post).find((item) => item !== chosen),
  };
}

export function primaryTranslation(post: Post) {
  const lang = availableLangs(post)[0] ?? 'en';
  return getTranslation(post, lang);
}

export function searchText(post: Post, lang: Lang) {
  const primary = getTranslation(post, lang);
  const all = Object.values(post.translations)
    .map((translation: PostTranslation | undefined) => `${translation?.title ?? ''} ${translation?.excerpt ?? ''}`)
    .join(' ');
  return `${post.slug} ${post.tags.join(' ')} ${primary.title} ${primary.excerpt} ${all}`.toLowerCase();
}

export function filterPosts(posts: Post[], lang: Lang, query: string, tag: string | null) {
  const normalized = query.trim().toLowerCase();
  return posts.filter((post) => {
    if (tag && !post.tags.some((item) => item.toLowerCase() === tag.toLowerCase())) return false;
    if (!normalized) return true;
    return searchText(post, lang).includes(normalized);
  });
}

export function collectTags(posts: Post[]) {
  const map = new Map<string, number>();
  posts.forEach((post) => post.tags.forEach((tag) => map.set(tag, (map.get(tag) ?? 0) + 1)));
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function postReadingTime(post: Post, lang: Lang) {
  return readingTime(getTranslation(post, lang).content);
}

export function postUrl(post: Post, lang: Lang) {
  const params = new URLSearchParams({ post: post.slug, lang });
  return `blog.html?${params.toString()}`;
}

export function postViewNames(slug: string) {
  const safe = safeViewName(slug);
  return {
    cover: `post-cover-${safe}`,
    title: `post-title-${safe}`,
  };
}

const PRESET_GRADIENTS: Record<string, string> = {
  aurora:
    'radial-gradient(ellipse at 12% 16%, #b8c7e6 0%, transparent 45%), radial-gradient(ellipse at 88% 20%, #6f7dff 0%, transparent 50%), radial-gradient(ellipse at 55% 100%, #e6b8a4 0%, transparent 58%), #0a0c12',
  ember:
    'radial-gradient(ellipse at 18% 20%, #ff8a5b 0%, transparent 55%), radial-gradient(ellipse at 82% 70%, #ff3355 0%, transparent 52%), radial-gradient(ellipse at 50% 0%, #ffd36e 0%, transparent 45%), #120809',
  iris:
    'radial-gradient(ellipse at 15% 25%, #9d8cff 0%, transparent 52%), radial-gradient(ellipse at 80% 25%, #b9d8e8 0%, transparent 55%), radial-gradient(ellipse at 60% 100%, #ff5ac8 0%, transparent 50%), #090a16',
  mint:
    'radial-gradient(ellipse at 15% 15%, #cfe0f2 0%, transparent 52%), radial-gradient(ellipse at 85% 70%, #8fa9d6 0%, transparent 48%), radial-gradient(ellipse at 50% 100%, #d3b9d9 0%, transparent 45%), #0b1018',
  ink:
    'radial-gradient(ellipse at 12% 20%, #3d4b66 0%, transparent 55%), radial-gradient(ellipse at 85% 20%, #9aa9c7 0%, transparent 42%), radial-gradient(ellipse at 60% 100%, #b8c7e6 0%, transparent 40%), #07090f',
  sun:
    'radial-gradient(ellipse at 20% 20%, #ffe66d 0%, transparent 52%), radial-gradient(ellipse at 85% 20%, #ff9e5c 0%, transparent 50%), radial-gradient(ellipse at 50% 100%, #ff5964 0%, transparent 50%), #140c06',
  grid:
    'linear-gradient(rgba(184,199,230,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(184,199,230,.12) 1px, transparent 1px), radial-gradient(ellipse at 20% 20%, rgba(184,199,230,.38), transparent 55%), radial-gradient(ellipse at 90% 80%, rgba(111,125,255,.5), transparent 55%), #080a0e',
};

export function isImageCover(cover: string | undefined) {
  if (!cover) return false;
  return /^(https?:\/\/|\/|data:image\/)/.test(cover);
}

export function coverStyle(cover: string | undefined): CSSProperties {
  if (isImageCover(cover) && cover) {
    return {
      backgroundImage: `linear-gradient(180deg, rgba(6,7,11,.02), rgba(6,7,11,.6)), url("${cover.replace(/"/g, '%22')}")`,
    };
  }
  const preset = cover && PRESET_GRADIENTS[cover] ? cover : 'aurora';
  return { background: PRESET_GRADIENTS[preset] };
}

export function presetCover(cover: string | undefined) {
  if (cover && PRESET_GRADIENTS[cover]) return cover;
  return 'aurora';
}

export const coverPresetKeys = Object.keys(PRESET_GRADIENTS);
