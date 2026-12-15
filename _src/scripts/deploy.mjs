import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.join(here, '..');
const repoRoot = path.join(srcRoot, '..');
const dist = path.join(srcRoot, 'dist');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('No build found. Run `npm run build` first.');
  process.exit(1);
}

const rootAssets = path.join(repoRoot, 'assets');
fs.rmSync(rootAssets, { recursive: true, force: true });
fs.cpSync(path.join(dist, 'assets'), rootAssets, { recursive: true });

// The flag-emoji font and any other public asset folders need to live at the
// repository root too, otherwise GitHub Pages returns 404 for them.
for (const dir of ['fonts', 'flags']) {
  const source = path.join(dist, dir);
  if (!fs.existsSync(source)) continue;
  const target = path.join(repoRoot, dir);
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(source, target, { recursive: true });
}

const rootFiles = [
  'index.html',
  'blog.html',
  'admin.html',
  '404.html',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'robots.txt',
  'site.webmanifest',
  'sitemap.xml',
  'avatar.jpg',
  'og.png',
  'seed-posts.json',
  'oauth.json',
];

for (const file of rootFiles) {
  const source = path.join(dist, file);
  if (!fs.existsSync(source)) {
    console.warn(`skip missing ${file}`);
    continue;
  }
  fs.copyFileSync(source, path.join(repoRoot, file));
}

// Merge uploads so admin-uploaded images survive a future deploy.
if (fs.existsSync(path.join(dist, 'uploads'))) {
  fs.cpSync(path.join(dist, 'uploads'), path.join(repoRoot, 'uploads'), {
    recursive: true,
    force: true,
  });
}

// Keep the GitHub Pages bypass file. The custom domain currently has no
// DNS record, so the site is intentionally served from keenranlee.github.io.
fs.writeFileSync(path.join(repoRoot, '.nojekyll'), '');

// If this is the very first deploy, seed the content files.
const posts = path.join(repoRoot, 'posts.json');
if (!fs.existsSync(posts)) {
  fs.copyFileSync(path.join(srcRoot, 'seed', 'posts.json'), posts);
  console.log('seeded posts.json');
}
const siteConfig = path.join(repoRoot, 'site.json');
if (!fs.existsSync(siteConfig)) {
  fs.copyFileSync(path.join(dist, 'site.json'), siteConfig);
  console.log('seeded site.json');
}

console.log('Deployed build to repository root.');
console.log('Kept posts.json, site.json, uploads and _src intact.');
