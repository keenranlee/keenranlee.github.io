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
  'oauth.json',
  'llms.txt',
];

for (const file of rootFiles) {
  const source = path.join(dist, file);
  if (!fs.existsSync(source)) {
    console.warn(`skip missing ${file}`);
    continue;
  }
  fs.copyFileSync(source, path.join(repoRoot, file));
}

// Keep the GitHub Pages bypass file. The custom domain currently has no
// DNS record, so the site is intentionally served from keenranlee.github.io.
fs.writeFileSync(path.join(repoRoot, '.nojekyll'), '');

// The public frontend repo is framework-only: dynamic content (posts, site
// config, uploads, comments, etc.) lives in the private site-data repo.
// The admin console is served exclusively by the backend Worker, so never
// leave legacy admin files in the public build.
for (const legacy of ['posts.json', 'seed-posts.json', 'site.json', 'uploads', 'admin.html']) {
  fs.rmSync(path.join(repoRoot, legacy), { recursive: true, force: true });
}

console.log('Deployed framework build to repository root.');
console.log('Dynamic data stays in keenranlee/site-data; removed legacy local data copies.');
