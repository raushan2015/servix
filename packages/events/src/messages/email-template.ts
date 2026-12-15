// Author: RAUSHAN KUMAR CHAUDHARY
import { EMAIL_IMAGES } from './email-images.js';
import type { Notice, NoticeRow, NoticeTone } from './notice.js';

/** Solid colour of a tone, and the tint and ink of its pill. */
const TONE: Record<NoticeTone, { solid: string; tint: string; ink: string }> = {
  info: { solid: '#2f84fc', tint: '#e7f0ff', ink: '#1a5fd0' },
  success: { solid: '#16a34a', tint: '#dcfce7', ink: '#15803d' },
  warning: { solid: '#e08a0b', tint: '#fef3c7', ink: '#b45309' },
  danger: { solid: '#e11d48', tint: '#ffe4e6', ink: '#be123c' },
};
const INK = '#0b1b33';
const TEXT = '#33425a';
const MUTED = '#66758c';
const LINE = '#e3e9f2';
const SOFT = '#f4f7fb';
// Space Grotesk where the reader has it; mail apps mostly show the system's own font.
const FONT = "font-family:'Space Grotesk',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cid = (name: string) => `${name}@servix`;
/** Layout tables only: mail programs lay out nothing else the same way. */
const table = (attrs: string, rows: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${attrs}>${rows}</table>`;

const pill = (value: string, tone: NoticeTone) => `<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${TONE[tone].tint};color:${TONE[tone].ink};font-size:12px;font-weight:700;line-height:18px">${esc(value)}</span>`;

function stats(n: Notice): string {
  if (!n.stats?.length) return '';
  const width = Math.floor(100 / n.stats.length);
  const cells = n.stats
    .map(
      (s, i) =>
        `<td width="${width}%" valign="top" style="padding:${i ? '0 0 0 8px' : '0'}">${table(
          `width="100%" bgcolor="${SOFT}" style="background:${SOFT};border-radius:10px"`,
          `<tr><td align="center" style="padding:14px 4px 12px;${FONT}"><div style="font-size:24px;line-height:28px;font-weight:700;color:${s.tone ? TONE[s.tone].ink : INK}">${esc(s.value)}</div><div style="font-size:11px;line-height:16px;color:${MUTED};padding-top:2px">${esc(s.label)}</div></td></tr>`,
        )}</td>`,
    )
    .join('');
  return `<tr><td style="padding-top:22px">${table('width="100%"', `<tr>${cells}</tr>`)}</td></tr>`;
}

function facts(rows: NoticeRow[] | undefined): string {
  if (!rows?.length) return '';
  const body = rows
    .map((r, i) => {
      const top = i ? `border-top:1px solid ${LINE};` : '';
      return `<tr><td width="38%" valign="top" style="${top}padding:11px 14px;${FONT};font-size:13px;line-height:20px;color:${MUTED}">${esc(r.label)}</td><td valign="top" style="${top}padding:11px 14px;${FONT};font-size:14px;line-height:20px;font-weight:600;color:${INK};word-break:break-word">${r.tone ? pill(r.value, r.tone) : esc(r.value)}</td></tr>`;
    })
    .join('');
  return `<tr><td style="padding-top:22px">${table(`width="100%" style="border:1px solid ${LINE};border-radius:10px;border-collapse:separate"`, body)}</td></tr>`;
}

function list(t: Notice['table']): string {
  if (!t?.rows.length) return '';
  const head = `<tr>${t.head.map((h, i) => `<td bgcolor="${SOFT}" align="${i ? 'right' : 'left'}" style="background:${SOFT};padding:9px 14px;${FONT};font-size:11px;line-height:16px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${MUTED}">${esc(h)}</td>`).join('')}</tr>`;
  const body = t.rows
    .map((r) => `<tr>${r.map((c, i) => `<td align="${i ? 'right' : 'left'}" valign="top" style="border-top:1px solid ${LINE};padding:11px 14px;${FONT};font-size:14px;line-height:20px;color:${i ? TEXT : INK};${i ? 'white-space:nowrap' : 'font-weight:600;word-break:break-word'}">${esc(c)}</td>`).join('')}</tr>`)
    .join('');
  const title = t.title ? `<div style="${FONT};font-size:13px;line-height:20px;font-weight:700;color:${INK};padding-bottom:8px">${esc(t.title)}</div>` : '';
  return `<tr><td style="padding-top:24px">${title}${table(`width="100%" style="border:1px solid ${LINE};border-radius:10px;border-collapse:separate;overflow:hidden"`, head + body)}</td></tr>`;
}

function action(n: Notice): string {
  if (!n.action) return '';
  const url = esc(n.action.url);
  const button = table('', `<tr><td bgcolor="${TONE.info.solid}" style="background:${TONE.info.solid};border-radius:10px"><a href="${url}" style="display:inline-block;padding:13px 26px;${FONT};font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${esc(n.action.label)} &rarr;</a></td></tr>`);
  return `<tr><td style="padding-top:26px">${button}<div style="${FONT};font-size:12px;line-height:18px;color:${MUTED};padding-top:12px;word-break:break-all">Or open <a href="${url}" style="color:${TONE.info.ink};text-decoration:underline">${url}</a></div></td></tr>`;
}

/** The same message for a mail program that shows no HTML. */
function plain(n: Notice): string {
  const parts = [n.label.toUpperCase(), n.title];
  if (n.text?.trim()) parts.push('', n.text.trim());
  if (n.stats?.length) parts.push('', n.stats.map((s) => `${s.label}: ${s.value}`).join(' · '));
  if (n.rows?.length) parts.push('', ...n.rows.map((r) => `${r.label}: ${r.value}`));
  if (n.table?.rows.length) parts.push('', ...(n.table.title ? [`${n.table.title}:`] : []), ...n.table.rows.map((r) => `• ${r.join(' — ')}`));
  if (n.action) parts.push('', `${n.action.label}: ${n.action.url}`);
  parts.push('', `— ${n.footer}`);
  return parts.join('\n');
}

/**
 * One email of Servix: the logo, a badge with the icon of the message in the colour of its tone, the
 * title, then whatever the message has — text, number tiles, a table of facts, a list, one button.
 * Everything is in tables with the styles written on each cell, and the pictures travel inside the email
 * (emailImages), so it looks the same in Gmail, Outlook and Apple Mail, also for a panel no one outside
 * can reach.
 */
export function renderEmail(n: Notice): { html: string; text: string } {
  const tone = TONE[n.tone];
  const head = table(
    '',
    `<tr><td valign="middle"><img src="cid:${cid('logo')}" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px"></td><td valign="middle" style="padding-left:12px;${FONT}"><div style="font-size:17px;line-height:20px;font-weight:700;letter-spacing:1px;color:#ffffff">SERVIX</div><div style="font-size:12px;line-height:16px;color:#8b9bb5">by TECHSHAN</div></td></tr>`,
  );
  const badge = table(
    '',
    // The badge is a table of its own: a title of three lines must not stretch it.
    `<tr><td width="48" valign="top">${table('', `<tr><td width="48" height="48" align="center" valign="middle" bgcolor="${tone.solid}" style="background:${tone.solid};border-radius:12px"><img src="cid:${cid(`icon-${n.icon}`)}" width="24" height="24" alt="" style="display:block;border:0"></td></tr>`)}</td><td valign="middle" style="padding-left:14px;${FONT}"><div style="font-size:11px;line-height:16px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${tone.ink}">${esc(n.label)}</div><div style="font-size:20px;line-height:27px;font-weight:700;color:${INK};padding-top:2px;word-break:break-word">${esc(n.title)}</div></td></tr>`,
  );
  const text = n.text?.trim() ? `<tr><td style="padding-top:20px;${FONT};font-size:15px;line-height:24px;color:${TEXT};white-space:pre-wrap;word-break:break-word">${esc(n.text.trim())}</td></tr>` : '';
  const card = table('width="100%"', `<tr><td>${badge}</td></tr>${text}${stats(n)}${facts(n.rows)}${list(n.table)}${action(n)}`);
  const page = table(
    'width="600" align="center" style="width:100%;max-width:600px"',
    `<tr><td bgcolor="#061628" style="background:#061628;border-radius:14px 14px 0 0;padding:20px 28px">${head}</td></tr>` +
      `<tr><td height="4" bgcolor="${tone.solid}" style="background:${tone.solid};font-size:0;line-height:0">&nbsp;</td></tr>` +
      `<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:0 0 14px 14px;padding:30px 28px 32px">${card}</td></tr>` +
      `<tr><td align="center" style="padding:20px 28px 0;${FONT};font-size:12px;line-height:18px;color:${MUTED}">${esc(n.footer)}</td></tr>`,
  );
  // What the inbox shows next to the subject.
  const preview = esc((n.text?.trim() || n.rows?.map((r) => `${r.label}: ${r.value}`).join(' · ') || n.label).slice(0, 140));
  const html =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(n.title)}</title></head>` +
    `<body style="margin:0;padding:0;background:#eef2f7"><div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#eef2f7">${preview}</div>` +
    `${table('width="100%" bgcolor="#eef2f7" style="background:#eef2f7"', `<tr><td align="center" style="padding:28px 12px 36px">${page}</td></tr>`)}</body></html>`;
  return { html, text: plain(n) };
}

/** A picture that travels inside an email, named by the `cid:` the HTML shows it with. */
export interface EmailImage {
  cid: string;
  filename: string;
  /** PNG, base64. */
  content: string;
}

/** The pictures an email made by renderEmail shows — only those its HTML names. */
export function emailImages(html: string | undefined): EmailImage[] {
  if (!html) return [];
  return Object.entries(EMAIL_IMAGES)
    .map(([name, content]) => ({ cid: cid(name === 'logo' ? name : `icon-${name}`), filename: `${name}.png`, content }))
    .filter((i) => html.includes(`cid:${i.cid}`));
}
