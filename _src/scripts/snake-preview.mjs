import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 500 }, deviceScaleFactor: 1 });
await page.goto('file:///C:/Users/Administrator/AppData/Local/Temp/opencode/snake-preview.html', { waitUntil: 'load' });
for (const [ms, name] of [[300, 'snake-0'], [2500, 'snake-2'], [5000, 'snake-7']]) {
  await page.waitForTimeout(ms === 300 ? 300 : 2500);
  await page.screenshot({ path: `C:/Users/Administrator/keenranlee.github.io/design/${name}.png`, fullPage: true });
}
await browser.close();
