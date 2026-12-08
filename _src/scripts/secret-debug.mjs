import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'en-GB' });
await page.goto('https://keenranlee.github.io/', { waitUntil: 'networkidle' });
await page.waitForTimeout(2400);
const count = await page.locator('.secret-trigger').count();
console.log('BUTTONS', count);
for (let i = 0; i < 6; i++) {
  await page.locator('.secret-trigger').click();
  console.log('click', i + 1, 'url', page.url(), 'toast', await page.locator('.toast').count());
  await page.waitForTimeout(120);
}
await page.waitForTimeout(1200);
console.log('FINAL', page.url());
const result = await page.evaluate(() => {
  const btn = document.querySelector('.secret-trigger');
  return { html: btn?.outerHTML, disabled: btn?.disabled };
});
console.log(result);
await browser.close();
