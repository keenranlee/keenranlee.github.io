import { dump, JSON_SCHEMA, load } from 'js-yaml';
import type { Lang, Post, PostTranslation } from '@/types';
import { slugify, stripMarkdown } from '@/lib/utils';

export interface ImportResult {
  post: Post;
  warnings: string[];
  detectedLang: Lang;
}

function yamlValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  return value;
}

function stringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => stringArray(item))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === 'number') return [String(value)];
  return [];
}

function normalizeDate(value: unknown, fallback = new Date()): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) {
    const cleaned = value.trim().replace(/\//g, '-').replace(' ', 'T');
    const date = new Date(cleaned);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return fallback.toISOString();
}

function hasCjk(text: string) {
  return /[\u3400-\u9fff]/.test(text);
}

function autoExcerpt(content: string) {
  const text = stripMarkdown(content)
    .replace(/^(原文|转载|本文)[^\n]*/g, '')
    .trim();
  if (text.length <= 180) return text;
  return `${text.slice(0, 177).trim()}…`;
}

function transformBody(body: string, warnings: string[]) {
  let content = body.replace(/<!--\s*more\s*-->/gi, '').trim();

  content = content.replace(
    /\{%\s*mermaid\s*%\}([\s\S]*?)\{%\s*endmermaid\s*%\}/gi,
    (_match, code: string) => `\n\`\`\`mermaid\n${code.trim()}\n\`\`\`\n`,
  );

  content = content.replace(
    /\{%\s*asset_img\s+([^\s%]+)\s*([^%]*?)\s*%\}/gi,
    (_match, file: string, alt: string) => {
      warnings.push(`Converted a Hexo asset_img tag (${file}). Check the image path after import.`);
      return `![${alt || ''}](${file})`;
    },
  );

  content = content.replace(
    /\{%\s*link\s+([^\s%]+)\s+([^%]+?)\s*%\}/gi,
    (_match, text: string, url: string) => {
      warnings.push('Converted a Hexo link tag.');
      return `[${text}](${url})`;
    },
  );

  if (/\{%[\s\S]*?%\}/.test(content)) {
    warnings.push('This file contains Hexo/Butterfly shortcodes that were left untouched. Preview before publishing.');
  }
  if (/!\[[^\]]*\]\((?!https?:|\/|data:)/.test(content)) {
    warnings.push('Relative image paths were found. Upload the images to /uploads and update the Markdown.');
  }

  return content;
}

function stripFrontmatter(markdown: string) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);
  if (!match) return { meta: {} as Record<string, unknown>, body: markdown, hasFrontmatter: false };
  let meta: Record<string, unknown> = {};
  try {
    const parsed = load(match[1], { schema: JSON_SCHEMA });
    if (parsed && typeof parsed === 'object') meta = parsed as Record<string, unknown>;
  } catch {
    // The caller adds a warning via hasFrontmatter but malformed YAML is still body text.
  }
  return { meta, body: match[2] ?? '', hasFrontmatter: true };
}

export function parseButterflyMarkdown(
  filename: string,
  markdown: string,
  languageOverride?: Lang,
): ImportResult {
  const warnings: string[] = [];
  const { meta, body, hasFrontmatter } = stripFrontmatter(markdown);
  if (!hasFrontmatter) warnings.push('No YAML frontmatter found. Title and date were inferred.');

  const title =
    (typeof meta.title === 'string' && meta.title.trim()) ||
    filename.replace(/\.md$/i, '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_]/g, ' ');
  const date = normalizeDate(meta.date ?? meta.created);
  const updatedRaw = meta.updated ?? meta.modified;
  const updated = updatedRaw ? normalizeDate(updatedRaw) : undefined;
  const tagsRaw = [...stringArray(meta.tags), ...stringArray(meta.categories)];
  const tags = [...new Set(tagsRaw)].slice(0, 12);
  const coverRaw = meta.cover ?? meta.top_img ?? meta.image;
  let cover = typeof coverRaw === 'string' ? coverRaw.trim() : 'aurora';
  if (!cover || cover === 'false' || cover === 'true') cover = 'aurora';
  if (/^\/?img\//i.test(cover) || /^images\//i.test(cover)) {
    warnings.push(`Cover image "${cover}" is local to the old blog. Upload it or choose a gradient cover.`);
    cover = 'aurora';
  }

  const content = transformBody(body, warnings);
  const metaLang = String(meta.lang ?? meta.language ?? '').toLowerCase();
  const detectedLang: Lang =
    languageOverride ??
    (metaLang === 'en'
      ? 'en'
      : metaLang === 'yue' || metaLang === 'zh-hk'
        ? 'yue'
        : metaLang === 'zh' || metaLang === 'zh-cn' || metaLang === 'zh-hans'
          ? 'zh'
          : hasCjk(`${title} ${content}`)
            ? 'zh'
            : 'en');

  const descriptionRaw = meta.description ?? meta.excerpt;
  const excerpt =
    typeof descriptionRaw === 'string' && descriptionRaw.trim()
      ? descriptionRaw.trim().slice(0, 220)
      : autoExcerpt(content);

  const sourceSlug =
    (typeof meta.abbrlink === 'string' && meta.abbrlink) ||
    (typeof meta.slug === 'string' && meta.slug) ||
    (typeof meta.permalink === 'string' && meta.permalink.split('/').filter(Boolean).pop()) ||
    filename.replace(/\.md$/i, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
  const slug = slugify(String(sourceSlug)) || `note-${Date.now().toString(36)}`;

  const translation: PostTranslation = {
    title: title.trim(),
    excerpt,
    content,
  };

  const post: Post = {
    slug,
    date,
    ...(updated ? { updated } : {}),
    tags,
    cover,
    translations: { [detectedLang]: translation },
  };

  return { post, warnings, detectedLang };
}

export async function readMarkdownFile(
  file: File,
  languageOverride?: Lang,
): Promise<ImportResult> {
  if (!/\.(md|markdown|txt)$/i.test(file.name)) {
    throw new Error(`${file.name} is not a Markdown file.`);
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error(`${file.name} is larger than 2 MB.`);
  }
  const text = await file.text();
  return parseButterflyMarkdown(file.name, text, languageOverride);
}

export function exportButterflyMarkdown(post: Post, lang: Lang): string {
  const translation =
    post.translations[lang] ??
    Object.values(post.translations).find((item) => item?.content) ??
    ({ title: 'Untitled', excerpt: '', content: '' } as PostTranslation);
  const date = new Date(post.date);
  const dateString = Number.isNaN(date.getTime())
    ? post.date
    : date.toISOString().slice(0, 19).replace('T', ' ');
  const meta = {
    title: translation.title,
    date: dateString,
    tags: post.tags,
    categories: post.tags.slice(0, 1),
    cover: post.cover,
    description: translation.excerpt,
    lang,
  };
  return `---\n${dump(meta, { lineWidth: 120, noRefs: true, schema: JSON_SCHEMA })}---\n\n${translation.content}\n`;
}

export function exportFilename(post: Post) {
  const day = post.date.slice(0, 10);
  return `${day}-${post.slug || 'note'}.md`;
}

export function emptyPost(lang: Lang = 'yue'): Post {
  return {
    slug: '',
    date: new Date().toISOString(),
    tags: [],
    cover: 'aurora',
    translations: {
      [lang]: { title: '', excerpt: '', content: '' },
    },
  };
}
