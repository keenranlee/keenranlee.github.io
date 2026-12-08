import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { load, JSON_SCHEMA } from 'js-yaml';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const seedDir = path.join(root, 'seed');
const sourceDir = path.join(seedDir, 'source');
const publicDir = path.join(root, 'public');
const repoRoot = path.join(root, '..');

function splitFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!match) return { meta: {}, body: raw };
  let meta = {};
  try {
    meta = load(match[1], { schema: JSON_SCHEMA }) ?? {};
  } catch (error) {
    throw new Error(`Invalid YAML frontmatter: ${error.message}`);
  }
  return { meta, body: match[2] ?? '' };
}

const manifest = JSON.parse(fs.readFileSync(path.join(seedDir, 'manifest.json'), 'utf8'));

const posts = manifest.posts.map((entry) => {
  const translations = {};
  for (const [lang, file] of Object.entries(entry.translations)) {
    const raw = fs.readFileSync(path.join(sourceDir, file), 'utf8');
    const { meta, body } = splitFrontmatter(raw);
    if (!meta.title) throw new Error(`${file} is missing a title`);
    translations[lang] = {
      title: String(meta.title),
      excerpt: String(meta.excerpt ?? ''),
      content: body.trim(),
    };
  }
  return {
    slug: entry.slug,
    date: entry.date,
    ...(entry.updated ? { updated: entry.updated } : {}),
    tags: entry.tags ?? [],
    cover: entry.cover ?? 'aurora',
    ...(entry.featured ? { featured: true } : {}),
    translations,
  };
});

posts.sort((a, b) => new Date(b.date) - new Date(a.date));

const index = {
  version: 1,
  updatedAt: new Date().toISOString(),
  posts,
};

const json = `${JSON.stringify(index, null, 2)}\n`;
fs.mkdirSync(seedDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.writeFileSync(path.join(seedDir, 'posts.json'), json);
fs.writeFileSync(path.join(publicDir, 'seed-posts.json'), json);

const rootPosts = path.join(repoRoot, 'posts.json');
if (process.argv.includes('--write-root')) {
  if (!fs.existsSync(rootPosts)) {
    fs.writeFileSync(rootPosts, json);
    console.log('seeded posts.json at repository root');
  } else {
    console.log('kept existing repository posts.json');
  }
}

console.log(`built ${posts.length} posts (${json.length} bytes)`);
