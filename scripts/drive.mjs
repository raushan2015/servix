// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Drive a signed-in page for a hand-written check of a feature.
 *
 *   node --env-file=.env scripts/drive.mjs steps.mjs
 *
 * steps.mjs: `export default async ({ page, base, shot, stepUp }) => { … }`.
 * `shot(name)` saves test-results/drive/<name>.png; `stepUp()` answers the
 * password prompt when it shows.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const base = process.env.WEB_URL ?? 'http://localhost:3210';
const out = 'test-results/drive';
mkdirSync(out, { recursive: true });
const executablePath = process.env.CHROME_PATH ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: { width: 1536, height: 1024 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('console', (m) => m.type() === 'error' && console.log(`  [console] ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message.slice(0, 300)}`));
const res = await page.request.post(`${base}/api/auth/sign-in/email`, { data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, headers: { origin: base } });
if (!res.ok()) throw new Error(`Sign-in failed: ${res.status()}`);

const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const stepUp = async () => {
  // The prompt's own field: the page under it may have a password field too.
  const field = page.locator('dialog[open]', { hasText: "Confirm it's you" }).getByLabel('Password');
  if (!(await field.waitFor({ timeout: 3000 }).then(() => true, () => false))) return;
  await field.fill(process.env.ADMIN_PASSWORD);
  await field.press('Enter');
};
try {
  const steps = (await import(pathToFileURL(resolve(process.argv[2])).href)).default;
  await steps({ page, base, shot, stepUp });
} catch (e) {
  await shot('failure');
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
