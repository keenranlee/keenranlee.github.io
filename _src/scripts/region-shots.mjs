import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const url = 'file:///C:/Users/Administrator/AppData/Local/Temp/opencode/profile-new/preview-full.html';
const out = 'C:/Users/Administrator/keenranlee.github.io/design/';

async function shots(theme, prefix, viewport, dpr = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  const bounds = await page.locator('#' + theme).evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const top = rect.top + window.scrollY;
    const bottom = rect.bottom + window.scrollY;
    const hs = [...el.querySelectorAll('h2')].map((h) => h.getBoundingClientRect().top + window.scrollY);
    return { top, bottom, hs };
  });
  const ys = [bounds.top, ...bounds.hs, bounds.bottom];
  for (let i = 0; i < ys.length - 1; i++) {
    const start = Math.max(0, ys[i] - 6);
    const height = Math.min(viewport.height, ys[i + 1] - ys[i] + 10);
    await page.evaluate((y) => window.scrollTo(0, y), start);
    await page.waitForTimeout(120);
    await page.screenshot({ path: `${out}${prefix}-${i}.png`, clip: { x: 0, y: 0, width: viewport.width, height } });
  }
  await page.close();
}

await shots('dark', 'sec-dark', { width: 1000, height: 1500 });
await shots('light', 'sec-light', { width: 1000, height: 1500 });
await shots('dark', 'sec-mobile', { width: 390, height: 1700 }, 2);
await browser.close();
console.log('done');
