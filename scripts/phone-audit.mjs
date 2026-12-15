// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Phone layout audit: what a person cannot read or tap, page by page.
 *
 *   node --env-file=.env scripts/phone-audit.mjs [--size 390x844] [--tabs] /server /server/docker ...
 *
 * --tabs also opens every tab of the page, one after the other, and audits what it shows.
 * --dialogs presses every button of the page (and of every tab, and every item of every
 *   menu) and audits each window that opens; a picture of each goes to test-results/dialogs/ (or AUDIT_OUT).
 *   Nothing can change while it runs: every request other than a read is refused in the
 *   browser, and live connections (terminals) are closed.
 *
 * Reports, inside <main> (and any open dialog):
 *   overlap  two neighbours in one row drawn over each other
 *   spill    text running out of its own box (over whatever is next to it)
 *   cut      a button, heading, label or column header whose text is cut off
 *   clipped  an element sticking out of a box that hides overflow (not scrollable)
 *   small    a button or link under 28px in both directions (hard to tap)
 * Each line carries the element's text and classes to search the code for.
 */
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const i = args.indexOf('--size');
const dialogs = args.includes('--dialogs') ? !!args.splice(args.indexOf('--dialogs'), 1) : false;
const tabs = args.includes('--tabs') ? !!args.splice(args.indexOf('--tabs'), 1) : dialogs;
const [width, height] = (i >= 0 ? args.splice(i, 2)[1] : '390x844').split('x').map(Number);
const base = process.env.WEB_URL ?? 'http://localhost:3210';
const executablePath = process.env.CHROME_PATH ?? (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await context.newPage();
const res = await page.request.post(`${base}/api/auth/sign-in/email`, { data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, headers: { origin: base } });
if (!res.ok()) throw new Error(`Sign-in failed: ${res.status()}`);

export const audit = () => {
  const out = [];
  const cls = (el) => String(el.className?.baseVal ?? el.className ?? '').slice(0, 110);
  const txt = (el) => (el.innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  // A column squeezed to nothing still paints its text: `zero` lets it through.
  const visible = (el, zero = false) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return (r.width > 1 || zero) && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
  };
  const roots = [document.querySelector('main'), ...document.querySelectorAll('dialog[open]')].filter(Boolean);
  for (const root of roots) {
    for (const el of root.querySelectorAll('*')) {
      if (!visible(el, true)) continue;
      const s = getComputedStyle(el);
      if (!visible(el)) {
        if (el.children.length === 0 && txt(el) && s.overflowX === 'visible') out.push(`spill    "${txt(el)}"  <${el.tagName.toLowerCase()}> has no width  in ${cls(el.parentElement)}`);
        continue;
      }
      // overlap: children of a flex row / grid that share pixels
      if ((s.display.includes('flex') && !s.flexDirection.startsWith('column')) || s.display.includes('grid')) {
        const kids = [...el.children].filter((k) => visible(k) && !['absolute', 'fixed'].includes(getComputedStyle(k).position) && txt(k));
        for (let a = 0; a < kids.length; a++)
          for (let b = a + 1; b < kids.length; b++) {
            const [p, q] = [kids[a].getBoundingClientRect(), kids[b].getBoundingClientRect()];
            const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
            const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
            // The text itself has to collide, not just the boxes: measure the text of each.
            if (w > 3 && h > 3) {
              const range = (k) => {
                const r = document.createRange();
                r.selectNodeContents(k);
                return r.getBoundingClientRect();
              };
              const [tp, tq] = [range(kids[a]), range(kids[b])];
              const tw = Math.min(tp.right, tq.right) - Math.max(tp.left, tq.left);
              const th = Math.min(tp.bottom, tq.bottom) - Math.max(tp.top, tq.top);
              if (tw > 3 && th > 3) out.push(`overlap  "${txt(kids[a])}" × "${txt(kids[b])}"  in <${el.tagName.toLowerCase()}> ${cls(el)}`);
            }
          }
      }
      // spill: the element's own text is wider than the element
      if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && s.display !== 'inline' && s.overflowX === 'visible') {
        const range = document.createRange();
        range.selectNodeContents(el);
        const [r, t] = [el.getBoundingClientRect(), range.getBoundingClientRect()];
        // Unless a scrolling box around it lets the finger reach the rest.
        if ((t.right > r.right + 3 || t.left < r.left - 3) && s.whiteSpace !== 'normal') out.push(`spill    "${txt(el)}"  <${el.tagName.toLowerCase()}> ${cls(el)}  in ${cls(el.parentElement)}`);
      }
      // cut: text that does not fit a control or a heading
      const label = el.matches('button, a, h1, h2, h3, h4, th, label, [role=tab], [role=columnheader]') || (el.children.length === 0 && el.parentElement?.matches('button, a, [role=tab]'));
      const textWidth = () => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().width;
      };
      // (The text is measured, not scrollWidth: the enlarged tap area of a button would count as overflow.)
      if (label && el.scrollWidth > el.clientWidth + 1 && ['hidden', 'clip'].includes(s.overflowX) && txt(el) && textWidth() > el.clientWidth + 1) out.push(`cut      "${txt(el)}"  <${el.tagName.toLowerCase()}> ${cls(el)}`);
      // clipped: sticks out of a parent that hides it
      const parent = el.parentElement;
      if (parent && parent !== root) {
        const ps = getComputedStyle(parent);
        const [r, pr] = [el.getBoundingClientRect(), parent.getBoundingClientRect()];
        if (['hidden', 'clip'].includes(ps.overflowX) && r.right > pr.right + 4 && r.width > 8 && !['absolute', 'fixed'].includes(s.position) && el.matches('button, a, input, select')) out.push(`clipped  "${txt(el) || el.getAttribute('aria-label') || el.tagName}"  by <${parent.tagName.toLowerCase()}> ${cls(parent)}`);
      }
      // small: hard to hit with a finger
      if (el.matches('button, a[href], [role=tab], input[type=checkbox], select')) {
        const r = el.getBoundingClientRect();
        if (r.width < 28 && r.height < 28) out.push(`small    ${Math.round(r.width)}×${Math.round(r.height)} "${txt(el) || el.getAttribute('aria-label') || el.getAttribute('title') || el.tagName}"  <${el.tagName.toLowerCase()}> ${cls(el)}`);
      }
    }
  }
  return [...new Set(out)];
};

if (dialogs) {
  await page.route('**/*', (route) => (['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) ? route.fallback() : route.fulfill({ status: 500, json: { title: 'Refused by the phone audit', detail: 'Refused by the phone audit' } })));
  // Only the app's own live connections: the dev server needs its reload socket.
  await page.routeWebSocket(/\/api\//, (ws) => ws.close());
  page.on('dialog', (d) => d.dismiss().catch(() => undefined));
}

const report = async (name) => {
  const found = await page.evaluate(audit);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  const count = (k) => found.filter((l) => l.startsWith(k)).length;
  const shown = found.filter((x) => process.env.AUDIT_SMALL || !x.startsWith('small')).slice(0, Number(process.env.AUDIT_MAX ?? 40));
  // With --tabs only what is wrong is printed: there are hundreds of tabs.
  if (tabs && !shown.length && wide <= width) return;
  console.log(`${name}  overlap ${count('overlap')}  spill ${count('spill')}  cut ${count('cut')}  clipped ${count('clipped')}  small ${count('small')}${wide > width ? `  ⚠ page is ${wide}px wide` : ''}`);
  for (const l of shown) console.log(`    ${l}`);
};

const open = async (path) => {
  // Pages with live figures never go quiet: wait for the page itself, then a moment for its data.
  await page.goto(`${base}${path}`, { waitUntil: 'load', timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(2000);
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(800);
};
const pickTab = async (name) => {
  if (!name) return;
  await page.locator('main [role=tab]', { hasText: name }).first().click({ timeout: 3000 }).catch(() => undefined);
  await page.waitForTimeout(900);
};

/** The next button nobody pressed yet (inside `scope`), marked so it can be pressed; null when none is left. */
const nextButton = (scope, seen) =>
  page.evaluate(
    ([scope, seen]) => {
      document.querySelectorAll('[data-audit]').forEach((e) => e.removeAttribute('data-audit'));
      const label = (b) => (b.innerText || b.getAttribute('aria-label') || b.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      for (const root of document.querySelectorAll(scope))
        for (const b of root.querySelectorAll('button, [role=button], [role=menuitem]')) {
          if (!b.offsetParent || b.disabled || b.matches('[role=tab]') || b.closest('dialog')) continue;
          if (scope === 'main' && b.closest('[role=menu]')) continue;
          // Rows repeat the same buttons: one of each kind is enough.
          // (An icon button is told apart by its icon: its label often carries the row's name.)
          const icon = b.innerText.trim() ? '' : String(b.querySelector('svg')?.getAttribute('class') ?? '');
          const key = `${icon || label(b)}|${String(b.className).slice(0, 30)}`;
          if (!label(b) && !b.querySelector('svg')) continue;
          if (seen.includes(key)) continue;
          b.setAttribute('data-audit', '1');
          return { key, label: label(b) || 'icon', menu: b.getAttribute('aria-haspopup') === 'menu' };
        }
      return null;
    },
    [scope, seen],
  );
// A press can leave the page: then there is neither a window nor a menu to look at.
const shown = () => page.evaluate(() => ({ dialog: !!document.querySelector('dialog[open]'), menu: !!document.querySelector('[role=menu]') })).catch(() => ({ dialog: false, menu: false }));
/** A press took us to another page (a selection kept in the address, like ?agent=…, is still the same page). */
const left = (url) => new URL(page.url()).pathname !== new URL(url).pathname;
let shots = 0;
const auditDialog = async (name) => {
  await page.waitForTimeout(500);
  await report(name).catch(() => undefined);
  const file = `${process.env.AUDIT_OUT ?? 'test-results/dialogs'}/${String(++shots).padStart(3, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').slice(0, 80)}.png`;
  await page.screenshot({ path: file });
};

/** Presses every button of what is on screen; windows that open are audited, then the page is loaded again. */
const pressAll = async (path, tab, seen) => {
  const where = `${path}${tab ? ` › ${tab}` : ''}`;
  const reset = async () => {
    await open(path);
    await pickTab(tab);
  };
  /** Esc closes a window; the page is only loaded again when that did not work. */
  const close = async () => {
    for (let i = 0; i < 3 && (await shown()).dialog; i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }
    if ((await shown()).dialog) await reset();
  };
  for (let n = 0; n < 150; n++) {
    const b = await nextButton('main', seen).catch(() => reset().then(() => nextButton('main', seen)));
    if (!b) break;
    seen.push(b.key);
    const url = page.url();
    if (!(await page.locator('[data-audit]').click({ timeout: 2000 }).then(() => true, () => false))) continue;
    await page.waitForTimeout(450);
    let now = await shown();
    if (now.dialog) {
      await auditDialog(`${where} » ${b.label}`);
      await close();
      continue;
    }
    if (now.menu) {
      // Every item of the menu, opening the menu again for each.
      const items = [];
      for (let m = 0; m < 25; m++) {
        const item = await nextButton('[role=menu]', items).catch(() => null);
        if (!item) break;
        items.push(item.key);
        if (!(await page.locator('[data-audit]').click({ timeout: 2000 }).then(() => true, () => false))) break;
        await page.waitForTimeout(450);
        now = await shown();
        if (now.dialog) await auditDialog(`${where} » ${b.label} » ${item.label}`);
        if (now.dialog) await close();
        if (left(url)) await reset();
        if (!(await shown()).menu) {
          const again = page.locator(`main button[aria-haspopup=menu][aria-label=${JSON.stringify(b.label)}]`).first();
          if (!(await again.click({ timeout: 2000 }).then(() => true, () => false))) break;
          await page.waitForTimeout(350);
        }
      }
      await page.keyboard.press('Escape');
      continue;
    }
    // A details sheet that now covers the page would swallow every further press.
    const covered = await page.evaluate(() => [...document.querySelectorAll('main .fixed, body > .fixed')].some((e) => e.offsetHeight > innerHeight * 0.6 && e.offsetWidth > innerWidth * 0.8)).catch(() => true);
    if (left(url) || covered) await reset();
  }
  console.log(`  (${where}: ${seen.length} buttons pressed)`);
};

for (const path of args) {
  await open(path);
  await report(path);
  if (dialogs) {
    const names = await page.evaluate(() => [...document.querySelectorAll('main [role=tab]')].filter((t) => t.offsetParent && !t.disabled).map((t) => (t.innerText || '').trim()).filter(Boolean)).catch(() => []);
    // One list for the whole page: a button that every tab shows is pressed once.
    const seen = [];
    await pressAll(path, null, seen);
    for (const name of names.slice(1)) {
      await open(path);
      await pickTab(name);
      await pressAll(path, name, seen);
    }
    continue;
  }
  if (!tabs) continue;
  // Tabs are re-read after every click: opening one tab can bring a tab bar of its own.
  const seen = new Set();
  for (let round = 0; round < 60; round++) {
    const names = await page.evaluate(() => [...document.querySelectorAll('main [role=tab]')].filter((t) => t.offsetParent && t.getAttribute('aria-selected') !== 'true' && !t.disabled).map((t) => (t.innerText || t.getAttribute('aria-label') || '').trim()).filter(Boolean));
    const next = names.find((n) => !seen.has(n));
    if (!next) break;
    seen.add(next);
    const tab = page.locator('main [role=tab]', { hasText: next }).first();
    if (!(await tab.click({ timeout: 3000 }).then(() => true, () => false))) continue;
    await page.waitForTimeout(900);
    await report(`${path} › ${next}`);
  }
}
await page.request.post(`${base}/api/auth/sign-out`, { headers: { origin: base } }).catch(() => undefined);
await browser.close();
