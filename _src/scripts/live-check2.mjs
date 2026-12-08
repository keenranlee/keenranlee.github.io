import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark', locale: 'en-GB' });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`PAGE: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`CONSOLE: ${m.text()}`); });
await page.goto('https://keenranlee.github.io/', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(2500);
console.log('INITIAL LANG:', await page.locator('html').getAttribute('lang'));
console.log('INITIAL H1:', (await page.locator('h1').innerText()).slice(0, 50).replace(/\n/g, ' '));
console.log('SWITCH TEXT:', (await page.locator('.lang-switch').innerText()).replace(/\n/g, ' '));
await page.locator('.lang-switch__btn').nth(1).click();
await page.waitForTimeout(500);
console.log('AFTER YUE:', await page.locator('html').getAttribute('lang'), '|', (await page.locator('h1').innerText()).slice(0, 40).replace(/\n/g, ' '));
console.log('URL:', page.url());

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: 'dark', locale: 'zh-HK' });
const mp = await mobile.newPage();
await mp.goto('https://keenranlee.github.io/?lang=en', { waitUntil: 'networkidle', timeout: 60000 });
await mp.waitForTimeout(2500);
console.log('MOBILE LANGSWITCH:', await mp.locator('.lang-switch').isVisible(), '|', (await mp.locator('.lang-switch').innerText()).replace(/\n/g, ' '));
console.log('MOBILE H1:', (await mp.locator('h1').innerText()).slice(0, 50).replace(/\n/g, ' '));

const secret = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'dark', locale: 'en-GB' });
const sp = await secret.newPage();
await sp.goto('https://keenranlee.github.io/', { waitUntil: 'networkidle', timeout: 60000 });
await sp.waitForTimeout(2400);
const secretBtn = sp.locator('.secret-trigger');
for (let i = 0; i < 5; i++) { await secretBtn.click(); await sp.waitForTimeout(80); }
await sp.waitForTimeout(1000);
console.log('SECRET TARGET:', sp.url());
console.log('SECRET LOGIN:', await sp.locator('.login-form').isVisible().catch(() => false));

console.log('ERRORS:', [...new Set(errors)].slice(0, 10));
await browser.close();
