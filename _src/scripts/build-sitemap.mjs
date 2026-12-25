import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const studioOrigin = 'https://studio.keenran.top';
const blogOrigin = 'https://blog.keenran.top';

const day = (value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
};

const latest = day(new Date().toISOString());

const escapeXml = (value) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Dynamic post URLs come from the private data repo at runtime; the public
// frontend repo only ships this static framework-level sitemap.
const entries = [
  { loc: `${studioOrigin}/`, lastmod: latest, changefreq: 'monthly', priority: '1.0' },
  { loc: `${studioOrigin}/?lang=en`, lastmod: latest, changefreq: 'monthly', priority: '0.9' },
  { loc: `${studioOrigin}/?lang=yue`, lastmod: latest, changefreq: 'monthly', priority: '0.9' },
  { loc: `${studioOrigin}/?lang=zh`, lastmod: latest, changefreq: 'monthly', priority: '0.9' },
  { loc: `${blogOrigin}/`, lastmod: latest, changefreq: 'weekly', priority: '0.8' },
  { loc: `${blogOrigin}/?lang=en`, lastmod: latest, changefreq: 'weekly', priority: '0.7' },
  { loc: `${blogOrigin}/?lang=yue`, lastmod: latest, changefreq: 'weekly', priority: '0.7' },
  { loc: `${blogOrigin}/?lang=zh`, lastmod: latest, changefreq: 'weekly', priority: '0.7' },
];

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
console.log(`sitemap: ${entries.length} static urls`);
