// Author: RAUSHAN KUMAR CHAUDHARY
const base = process.env.WEB_URL ?? 'http://localhost:3210';
const { chromium } = await import('@playwright/test');
const pages = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1536, height: 1024 } });
const page = await context.newPage();
let log = [];
page.on('response', (r) => { if (r.url().includes('/api/v1/')) log.push(`${r.request().method()} ${decodeURIComponent(r.url().replace(base, '').replace(/%2F/g,'/'))} -> ${r.status()}`); });
page.on('console', (m) => m.type() === 'error' && !m.text().includes('favicon') && log.push(`[console] ${m.text().slice(0, 150)}`));
const res = await page.request.post(`${base}/api/auth/sign-in/email`, { data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, headers: { origin: base } });
if (!res.ok()) throw new Error('signin failed');
for (const p of pages) {
  log = [];
  await page.goto(`${base}${p}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  const bad = log.filter(l => /-> (4|5)\d\d|console/.test(l));
  console.log(`\n=== ${p} ===`);
  for (const l of [...new Set(log)]) console.log(l);
  if (!bad.length) console.log('(all API calls OK)');
}
await browser.close();
