// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Screenshot app pages for review.
 *
 *   node --env-file=.env scripts/screenshot.mjs [--size 1536x1024] [--full] [--out dir] /login /dashboard ...
 *
 * Signs in with ADMIN_EMAIL / ADMIN_PASSWORD for app pages. Uses the system
 * Chrome (CHROME_PATH or /usr/bin/google-chrome) if Playwright's is missing.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : fallback;
};
const [width, height] = opt('--size', '1536x1024').split('x').map(Number);
const out = opt('--out', 'test-results/screens');
const base = opt('--base', process.env.WEB_URL ?? 'http://localhost:3210');
const wait = Number(opt('--wait', '400')); // extra settle time, e.g. 3D scenes
// --full: the whole scrolling page (phone layouts), not only the first screen.
const full = args.includes('--full') ? !!args.splice(args.indexOf('--full'), 1) : false;
const pages = args.length ? args : ['/login', '/register', '/dashboard'];
mkdirSync(out, { recursive: true });

const executablePath = process.env.CHROME_PATH ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
// Software WebGL (SwiftShader) so 3D pages render in headless Chrome.
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`  [${m.type()}] ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message.slice(0, 300)}`));

const PUBLIC = ['/login', '/register', '/forgot-password'];
let signedIn = false;

for (const path of pages) {
  if (!PUBLIC.includes(path) && !signedIn) {
    const res = await page.request.post(`${base}/api/auth/sign-in/email`, {
      data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
      headers: { origin: base },
    });
    if (!res.ok()) throw new Error(`Sign-in failed: ${res.status()}`);
    signedIn = true;
  }
  if (PUBLIC.includes(path) && signedIn) {
    await context.clearCookies();
    signedIn = false;
  }
  // Retry once: in dev, a hot reload can land mid-navigation.
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' }).catch(async () => {
    await page.waitForTimeout(3000);
    await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(wait);
  const file = join(out, `${path.replace(/^\//, '').replace(/\//g, '_') || 'root'}-${width}x${height}.png`);
  await page.screenshot({ path: file, timeout: 180_000, fullPage: full }); // software WebGL can be slow
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - innerWidth,
    y: document.documentElement.scrollHeight - innerHeight,
  }));
  console.log(`${file}${overflow.x > 0 || overflow.y > 0 ? `  ⚠ overflow x=${overflow.x} y=${overflow.y}` : '  fits'}`);
}

// Sign out so repeated runs don't pile up sessions on the demo account.
if (signedIn) await page.request.post(`${base}/api/auth/sign-out`, { headers: { origin: base } }).catch(() => undefined);
await browser.close();
