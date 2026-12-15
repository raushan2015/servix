// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Dump visible text of a page's main content for mockup comparison, plus console/network errors.
 *
 *   node --env-file=.env scripts/dom-dump.mjs /server/settings/system [...]
 */
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = process.env.WEB_URL ?? 'http://localhost:3210';
const { chromium } = await import('@playwright/test');

const executablePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1536, height: 1024 } });
const page = await context.newPage();

const errors = [];
page.on('console', (m) => ['error'].includes(m.type()) && errors.push(`[console] ${m.text().slice(0, 200)}`));
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 200)}`));
page.on('response', (r) => r.status() >= 400 && errors.push(`[http ${r.status()}] ${r.request().method()} ${r.url().replace(base, '').slice(0, 120)}`));

const res = await page.request.post(`${base}/api/auth/sign-in/email`, {
  data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  headers: { origin: base },
});
if (!res.ok()) throw new Error(`Sign-in failed: ${res.status()}`);

for (const path of args) {
  errors.length = 0;
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(1200);
  const data = await page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body;
    // collect headings and panel titles in order
    const lines = [];
    const walk = (el) => {
      for (const node of el.children) {
        const tag = node.tagName.toLowerCase();
        const cls = (node.className && typeof node.className === 'string') ? node.className : '';
        if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') continue;
        const rect = node.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const own = Array.from(node.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).filter(Boolean);
        if (own.length) lines.push(`y${Math.round(rect.top + window.scrollY)} x${Math.round(rect.left)} ${own.join(' ')}`);
        walk(node);
      }
    };
    walk(main);
    const overflow = { x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight };
    return { lines, overflow };
  });
  console.log(`\n===== ${path} =====`);
  if (data.overflow.x > 0 || data.overflow.y > 0) console.log(`⚠ PAGE OVERFLOW x=${data.overflow.x} y=${data.overflow.y}`);
  for (const l of data.lines) console.log(l);
  for (const e of [...new Set(errors)]) console.log(e);
}
await browser.close();
