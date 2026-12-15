// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Phone layout check: which elements stick out of the screen, page by page.
 *
 *   node --env-file=.env scripts/overflow.mjs [--size 390x844] /server /server/docker ...
 *
 * Prints, for every page, the outermost elements wider than the viewport
 * (tag, classes, width) — the ones to fix; their children follow from them.
 */
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const i = args.indexOf('--size');
const [width, height] = (i >= 0 ? args.splice(i, 2)[1] : '390x844').split('x').map(Number);
const base = process.env.WEB_URL ?? 'http://localhost:3210';
const executablePath = process.env.CHROME_PATH ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
const page = await context.newPage();
const res = await page.request.post(`${base}/api/auth/sign-in/email`, { data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, headers: { origin: base } });
if (!res.ok()) throw new Error(`Sign-in failed: ${res.status()}`);

for (const path of args) {
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' }).catch(() => page.goto(`${base}${path}`, { waitUntil: 'networkidle' }));
  await page.waitForTimeout(900);
  const found = await page.evaluate(() => {
    const vw = innerWidth;
    const out = [];
    // An element inside its own horizontal scroller is fine: the scroller is what the finger moves.
    const scrolled = (el) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if ((o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') && p.getBoundingClientRect().right <= vw + 1) return true;
      }
      return false;
    };
    const walk = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > vw + 1 && !scrolled(el) && getComputedStyle(el).position !== 'fixed') {
        out.push(`${Math.round(r.left)}→${Math.round(r.right)}  <${el.tagName.toLowerCase()}> ${String(el.className?.baseVal ?? el.className).slice(0, 150)}`);
        return; // children follow from this one
      }
      for (const c of el.children) walk(c);
    };
    walk(document.querySelector('main') ?? document.body);
    return { doc: document.documentElement.scrollWidth, out };
  });
  console.log(`${path}  ${found.doc > width ? `⚠ page is ${found.doc}px wide` : 'ok'}`);
  for (const l of found.out.slice(0, 12)) console.log(`    ${l}`);
}
await page.request.post(`${base}/api/auth/sign-out`, { headers: { origin: base } }).catch(() => undefined);
await browser.close();
