import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const repoRoot = path.join(root, '..');
const origin = 'https://keenranlee.github.io';

const postsPath = fs.existsSync(path.join(repoRoot, 'posts.json'))
  ? path.join(repoRoot, 'posts.json')
  : path.join(root, 'seed', 'posts.json');
const data = JSON.parse(fs.readFileSync(postsPath, 'utf8'));
const posts = Array.isArray(data.posts) ? data.posts : [];

const day = (value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
};

const latest = new Date().toISOString();

const escapeXml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const entries = [
  { loc: `${origin}/`, lastmod: day(latest), changefreq: 'monthly', priority: '1.0' },
  { loc: `${origin}/?lang=en`, lastmod: day(latest), changefreq: 'monthly', priority: '0.9' },
  { loc: `${origin}/?lang=yue`, lastmod: day(latest), changefreq: 'monthly', priority: '0.9' },
  { loc: `${origin}/?lang=zh`, lastmod: day(latest), changefreq: 'monthly', priority: '0.9' },
  { loc: `${origin}/blog.html`, lastmod: day(latest), changefreq: 'weekly', priority: '0.8' },
  { loc: `${origin}/blog.html?lang=en`, lastmod: day(latest), changefreq: 'weekly', priority: '0.7' },
  { loc: `${origin}/blog.html?lang=yue`, lastmod: day(latest), changefreq: 'weekly', priority: '0.7' },
  { loc: `${origin}/blog.html?lang=zh`, lastmod: day(latest), changefreq: 'weekly', priority: '0.7' },
];

for (const post of posts) {
  const langs = Object.keys(post.translations || {});
  for (const lang of langs) {
    entries.push({
      loc: `${origin}/blog.html?post=${encodeURIComponent(post.slug)}&lang=${encodeURIComponent(lang)}`,
      lastmod: day(post.updated || post.date),
      changefreq: 'monthly',
      priority: '0.7',
    });
  }
}

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`,
  )
  .join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(root, 'public', 'sitemap.xml'), xml);
console.log(`sitemap: ${entries.length} urls`);
