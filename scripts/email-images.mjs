#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
// Writes packages/events/src/messages/email-images.ts: the pictures every email carries inside itself
// (the logo and the white icons of the badge), because a mail program cannot fetch them from a panel
// that is only reachable at home, and shows no SVG.
//
//   node scripts/email-images.mjs        (after changing the logo or the list of icons below)
import { createRequire } from 'node:module';
import { readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pnpm = join(root, 'node_modules/.pnpm');
const pkg = (name) => join(pnpm, readdirSync(pnpm).find((d) => d.startsWith(`${name}@`)), 'node_modules', name);
const sharp = createRequire(import.meta.url)(pkg('sharp'));

/** The name used in a message → the Lucide icon drawn for it (the icon set of the panel). */
const ICONS = { task: 'clipboard-check', agent: 'bot', alert: 'triangle-alert', security: 'shield-check', digest: 'chart-column', mail: 'mail-check', bell: 'bell', server: 'server' };
// Drawn at three times the size they are shown at, so they stay sharp on a phone.
const ICON_PX = 72;
const LOGO_PX = 120;

const attrs = (o) => Object.entries(o).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ');
const png = (input, size) => sharp(input, { density: 300 }).resize(size, size).png({ compressionLevel: 9, palette: true, colours: 64 }).toBuffer();

const out = {};
out.logo = await png(join(root, 'apps/web/public/images/brand/app-icon-512.png'), LOGO_PX);
for (const [name, icon] of Object.entries(ICONS)) {
  const { __iconData } = await import(pathToFileURL(join(pkg('lucide-react'), 'dist/esm/icons', `${icon}.mjs`)).href);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${__iconData.node.map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join('')}</svg>`;
  out[name] = await png(Buffer.from(svg), ICON_PX);
}

const lines = Object.entries(out).map(([name, buf]) => `  ${name}: '${buf.toString('base64')}',`);
writeFileSync(
  join(root, 'packages/events/src/messages/email-images.ts'),
  `// Written by scripts/email-images.mjs — do not edit by hand.\n/** PNG pictures (base64) an email carries inside itself: the logo and the white icons of the badge. */\nexport const EMAIL_IMAGES = {\n${lines.join('\n')}\n} as const;\n`,
);
console.log(Object.entries(out).map(([n, b]) => `${n} ${b.length} B`).join(' · '));
