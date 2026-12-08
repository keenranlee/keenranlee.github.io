import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark' });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`PAGE: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`CONSOLE: ${m.text()}`); });

await page.goto('https://keenranlee.github.io/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(2600);
console.log('TITLE:', await page.title());
console.log('LANG SWITCH VISIBLE:', await page.locator('.lang-switch').isVisible());
console.log('ENGLISH H1:', (await page.locator('h1').innerText()).slice(0, 60).replace(/\n/g, ' '));
await page.locator('.lang-switch__btn').nth(1).click();
await page.waitForTimeout(500);
console.log('AFTER SWITCH:', (await page.locator('h1').innerText()).slice(0, 60).replace(/\n/g, ' '));
console.log('URL:', page.url());

await page.goto('https://keenranlee.github.io/blog.html?lang=en', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(1500);
console.log('BLOG POSTS:', await page.locator('.post-card').count(), await page.locator('.blog-featured').count());
console.log('BLOG TITLE:', await page.locator('.blog-hero__title').innerText());

await page.goto('https://keenranlee.github.io/admin.html', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(800);
console.log('ADMIN LOGIN:', await page.locator('.login-form').isVisible());
console.log('ADMIN ROBOTS:', await page.locator('meta[name="robots"]').getAttribute('content'));

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark' });
const mp = await mobile.newPage();
await mp.goto('https://keenranlee.github.io/?lang=yue', { waitUntil: 'networkidle', timeout: 60000 });
await mp.waitForTimeout(2600);
console.log('MOBILE LANG VISIBLE:', await mp.locator('.lang-switch').isVisible());
console.log('MOBILE SWITCH TEXT:', await mp.locator('.lang-switch').innerText());

console.log('ERRORS:', [...new Set(errors)].slice(0, 15));
await browser.close();
