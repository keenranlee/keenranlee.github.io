import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, colorScheme: 'dark' });
await page.goto('file:///C:/Users/Administrator/AppData/Local/Temp/opencode/widgets/preview.html', { waitUntil: 'load' });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'C:/Users/Administrator/AppData/Local/Temp/opencode/widgets/preview.png', fullPage: true });
await browser.close();
