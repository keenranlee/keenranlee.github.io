import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const out = 'C:/Users/Administrator/keenranlee.github.io/design/';
const url = 'https://github.com/keenranlee';

async function inspect(name, viewport, colorScheme, mobile = false) {
  const ctx = await browser.newContext({ viewport, colorScheme, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3500);
  // scroll through the README to trigger lazy loading
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= total; y += 600) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const bodies = [...document.querySelectorAll('.markdown-body')];
    const body = bodies.find((b) => b.querySelector('picture')) || bodies[0];
    const r = body?.getBoundingClientRect();
    const imgs = [...(body?.querySelectorAll('img') || [])].map((i) => ({
      alt: (i.alt || '').slice(0, 42),
      nw: i.naturalWidth,
      nh: i.naturalHeight,
      w: Math.round(i.getBoundingClientRect().width),
      h: Math.round(i.getBoundingClientRect().height),
      complete: i.complete,
    }));
    return { bodyCount: bodies.length, width: Math.round(r?.width || 0), height: Math.round(r?.height || 0), imgs };
  });
  console.log(`== ${name} status=${resp.status()} readme=${info.width}x${info.height} bodyCount=${info.bodyCount} imgs=${info.imgs.length}`);
  const broken = info.imgs.filter((i) => !i.complete || i.nw === 0);
  console.log('broken:', JSON.stringify(broken));
  console.log('images:', info.imgs.map((i) => `${i.alt || '?'}(${i.nw}x${i.nh}->${i.w}x${i.h})`).join(' | '));
  if (errors.length) console.log('console errors:', errors.slice(0, 4));
  // screenshot top region with header
  await page.screenshot({ path: `${out}live-${name}-top.png` });
  const body = page.locator('.markdown-body').filter({ has: page.locator('picture') }).first();
  await body.screenshot({ path: `${out}live-${name}-readme.png`, timeout: 60000 }).catch((e) => console.log('readme shot err', e.message.slice(0, 100)));
  await ctx.close();
  return info;
}

await inspect('dark', { width: 1280, height: 900 }, 'dark');
await inspect('light', { width: 1280, height: 900 }, 'light');
await inspect('mobile', { width: 390, height: 844 }, 'dark', true);
await browser.close();
