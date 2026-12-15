import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 });
await page.goto('file:///C:/Users/Administrator/AppData/Local/Temp/opencode/profile-new/preview-full.html', { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1200);
const info = await page.evaluate(() => {
  const sec = document.querySelector('#dark');
  const imgs = [...sec.querySelectorAll('.tablewrap img')].map((i) => {
    const r = i.getBoundingClientRect();
    return { alt: i.alt, w: Math.round(r.width), h: Math.round(r.height), cw: i.complete, nw: i.naturalWidth };
  });
  const table = sec.querySelector('.tablewrap table').getBoundingClientRect();
  return { imgs, table: { w: Math.round(table.width), h: Math.round(table.height) } };
});
console.log(JSON.stringify(info, null, 1));
const sec = page.locator('#dark');
const box = await sec.boundingBox();
await page.screenshot({ path: 'C:/Users/Administrator/keenranlee.github.io/design/profile-mobile-signal.png', clip: { x: 0, y: 520, width: 390, height: 760 } });
await browser.close();
