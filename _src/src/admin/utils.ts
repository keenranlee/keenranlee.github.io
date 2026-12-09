import type { DraftPost, Lang, Post, PostIndex, PostTranslation } from '@/types';
import { slugify } from '@/lib/utils';

export const EMPTY_TRANSLATION: PostTranslation = { title: '', excerpt: '', content: '' };

export function preferredLang(post: Post): Lang {
  if (post.translations.yue?.title || post.translations.yue?.content) return 'yue';
  if (post.translations.zh?.title || post.translations.zh?.content) return 'zh';
  return 'en';
}

export function titleOf(post: Post) {
  return (
    post.translations.yue?.title?.trim() ||
    post.translations.zh?.title?.trim() ||
    post.translations.en?.title?.trim() ||
    post.slug ||
    'Untitled note'
  );
}

export function excerptOf(post: Post) {
  return (
    post.translations.yue?.excerpt ||
    post.translations.zh?.excerpt ||
    post.translations.en?.excerpt ||
    ''
  );
}

export function clonePost<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function makeDraft(post: Post, options: { localKey?: string; originalSlug?: string } = {}): DraftPost {
  return {
    ...clonePost(post),
    localKey: options.localKey ?? `published:${post.slug}`,
    savedAt: new Date().toISOString(),
    dirty: false,
    ...(options.originalSlug ? { originalSlug: options.originalSlug } : {}),
  };
}

export function cleanDraft(draft: DraftPost): Post {
  const translations: Partial<Record<Lang, PostTranslation>> = {};
  (['yue', 'zh', 'en'] as Lang[]).forEach((lang) => {
    const translation = draft.translations[lang];
    if (!translation) return;
    const title = translation.title.trim();
    const content = translation.content.trim();
    if (!title && !content) return;
    translations[lang] = {
      title,
      excerpt: translation.excerpt.trim(),
      content,
    };
  });

  return {
    slug: draft.slug.trim(),
    date: draft.date,
    ...(draft.updated ? { updated: draft.updated } : {}),
    tags: draft.tags.map((tag) => tag.trim()).filter(Boolean),
    cover: draft.cover || 'aurora',
    ...(draft.featured ? { featured: true } : {}),
    translations,
  };
}

export function buildPostIndex(posts: Post[], version = 1): PostIndex {
  const sorted = [...posts].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return {
    version,
    updatedAt: new Date().toISOString(),
    posts: sorted,
  };
}

const SLUG_RE = /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u;

export function validateDraft(draft: DraftPost, posts: Post[]): string[] {
  const errors: string[] = [];
  if (!draft.slug.trim()) errors.push('A slug is required.');
  else if (!SLUG_RE.test(draft.slug.trim())) {
    errors.push('Slugs can only contain letters, numbers and hyphens.');
  }
  if (Number.isNaN(new Date(draft.date).getTime())) errors.push('The date is not valid.');
  const active = (['yue', 'zh', 'en'] as Lang[]).filter((lang) => {
    const translation = draft.translations[lang];
    return Boolean(translation?.title.trim() || translation?.content.trim());
  });
  if (!active.length) errors.push('Write at least one language version.');
  active.forEach((lang) => {
    const translation = draft.translations[lang]!;
    const label = lang === 'yue' ? '粵語' : lang === 'zh' ? '简体中文' : 'English';
    if (!translation.title.trim()) errors.push(`Add a title for ${label}.`);
    if (!translation.content.trim()) errors.push(`Add content for ${label}.`);
  });
  if (
    draft.slug.trim() &&
    posts.some((post) => post.slug === draft.slug.trim() && post.slug !== draft.originalSlug)
  ) {
    errors.push('Another note already uses this slug.');
  }
  if (draft.tags.length > 12) errors.push('Use 12 tags or fewer.');
  return [...new Set(errors)];
}

export function uniqueSlug(base: string, existing: Set<string>) {
  const root = slugify(base) || `note-${Date.now().toString(36)}`;
  if (!existing.has(root)) return root;
  let index = 2;
  while (existing.has(`${root}-${index}`)) index += 1;
  return `${root}-${index}`;
}

export function toDateTimeLocal(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function fromDateTimeLocal(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export function relativeTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'unknown';
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' });
  if (abs < 60_000) return 'just now';
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour');
  if (abs < 2_592_000_000) return rtf.format(Math.round(diff / 86_400_000), 'day');
  return rtf.format(Math.round(diff / 2_592_000_000), 'month');
}

export function formatDateForAdmin(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
