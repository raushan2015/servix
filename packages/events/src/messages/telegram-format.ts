// Author: RAUSHAN KUMAR CHAUDHARY
import type { Notice, NoticeIcon, NoticeTone } from './notice.js';

/** Telegram's own limit is 4096 characters after formatting; the tags count here, so this is on the safe side. */
const MAX = 3900;
/** A table wider than this does not fit a phone in fixed-width type; it is written as a list of records instead. */
const TABLE_WIDTH = 34;

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

const ICON: Record<NoticeIcon, string> = { task: '📋', agent: '🤖', alert: '🚨', security: '🛡', digest: '📊', mail: '✉️', bell: '🔔', server: '🖥' };
const DOT: Record<NoticeTone, string> = { info: '🔵', success: '🟢', warning: '🟠', danger: '🔴' };

/**
 * One notification as a Telegram message (parse_mode HTML): the kind with its icon, the title in bold, the
 * text as a quote, the facts as "Label: value" lines. The link is not in the text: it is the button under
 * the message (telegramButton).
 */
export function telegramNotice(n: Notice): string {
  const parts = [`${ICON[n.icon]} ${esc(n.label.toUpperCase())}`, `<b>${esc(n.title)}</b>`];
  if (n.text?.trim()) parts.push('', `<blockquote>${esc(n.text.trim().slice(0, 1500))}</blockquote>`);
  if (n.stats?.length) parts.push('', ...n.stats.map((s) => `${s.tone ? `${DOT[s.tone]} ` : ''}${esc(s.label)}: <b>${esc(s.value)}</b>`));
  if (n.rows?.length) parts.push('', ...n.rows.map((r) => `${r.tone ? `${DOT[r.tone]} ` : ''}${esc(r.label)}: <b>${esc(r.value)}</b>`));
  if (n.table?.rows.length) parts.push('', ...(n.table.title ? [`<b>${esc(n.table.title)}</b>`] : []), ...n.table.rows.map((r) => `• ${esc(r[0] ?? '')}${r.length > 1 ? ` — <i>${esc(r.slice(1).join(' · '))}</i>` : ''}`));
  return parts.join('\n').slice(0, MAX);
}

/** The button under a notification. Telegram takes only addresses it could open itself, so none for a panel at "localhost". */
export function telegramButton(n: Notice): { inline_keyboard: { text: string; url: string }[][] } | undefined {
  if (!n.action || !/^https?:\/\/(?!localhost\b|127\.)[^\s/]+\.[^\s/]+/i.test(n.action.url)) return undefined;
  return { inline_keyboard: [[{ text: n.action.label, url: n.action.url }]] };
}

/** A formatted message as plain text — what is sent when Telegram refuses the formatting. */
export function telegramPlain(html: string): string {
  return html
    .replace(/<a href="([^"]*)">([^<]*)<\/a>/g, (_m, url: string, text: string) => (text === url ? url : `${text} (${url})`))
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

/** `**bold**`, `*italic*`, `` `code` ``, `~~struck~~` and `[links](https://…)` of one line, as Telegram HTML. */
function inline(line: string): string {
  const kept: string[] = [];
  const keep = (html: string) => `\uE000${kept.push(html) - 1}\uE000`;
  let s = esc(line);
  // Code and links first, set aside: nothing inside them is formatting.
  s = s.replace(/`([^`\n]+)`/g, (_m, code: string) => keep(`<code>${code}</code>`));
  s = s.replace(/\[([^\]\n]+)\]\(((?:https?|tg|mailto):[^\s)]+)\)/g, (_m, text: string, url: string) => keep(`<a href="${url.replace(/"/g, '&quot;')}">${text}</a>`));
  s = s
    .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w])__(?=\S)([^\n]*?\S)__(?!\w)/g, '$1<b>$2</b>')
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![*\w])/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_(?=[^\s_])([^_\n]*?[^\s_])_(?![_\w])/g, '$1<i>$2</i>')
    .replace(/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>');
  return s.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => kept[Number(i)]!);
}

/** The words of a table cell, without the marks around them (in fixed-width type they would only take room). */
const cellText = (c: string) => c.trim().replace(/\*\*|__|~~|`/g, '');
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(cellText);

/** A Markdown table: lined up in fixed-width type when it is narrow, else each row as a small record. */
function tableUnits(lines: string[]): string[] {
  const [head, , ...body] = lines.map(cells) as [string[], string[], ...string[][]];
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => (r[i] ?? '').length)));
  if (widths.reduce((a, w) => a + w, 0) + (widths.length - 1) * 3 <= TABLE_WIDTH) {
    const row = (r: string[]) => widths.map((w, i) => (r[i] ?? '').padEnd(w)).join(' │ ').trimEnd();
    const out = [row(head), widths.map((w) => '─'.repeat(w)).join('─┼─'), ...body.map(row)];
    return [`<pre>${esc(out.join('\n'))}</pre>`];
  }
  return body.map((r) => [`• <b>${esc(r[0] ?? '')}</b>`, ...head.slice(1).map((h, i) => (r[i + 1] ? `   ${esc(h)}: ${esc(r[i + 1]!)}` : '')).filter(Boolean)].join('\n'));
}

/** Lines of code in as many <pre> blocks as their length needs. */
function codeUnits(lines: string[], lang: string): string[] {
  const open = lang ? `<pre><code class="language-${lang}">` : '<pre>';
  const close = lang ? '</code></pre>' : '</pre>';
  const out: string[] = [];
  let part: string[] = [];
  let size = 0;
  for (const raw of lines) {
    // One endless line of code is cut: no message may be longer than Telegram takes.
    for (let line = esc(raw); ; line = line.slice(MAX - 200)) {
      const piece = line.slice(0, MAX - 200);
      if (size + piece.length + 1 > MAX - 100 && part.length) {
        out.push(open + part.join('\n') + close);
        part = [];
        size = 0;
      }
      part.push(piece);
      size += piece.length + 1;
      if (line.length <= MAX - 200) break;
    }
  }
  if (part.length) out.push(open + part.join('\n') + close);
  return out;
}

/**
 * What an AI wrote (Markdown) as Telegram messages (parse_mode HTML), each short enough to be sent:
 * headings bold, lists with bullets, code in code blocks, tables lined up, links as links. Every piece is
 * complete in itself — no tag is left open where a long answer is cut.
 */
export function telegramFromMarkdown(markdown: string): string[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  /** Pieces of HTML that are complete in themselves; a message is some of them, one per line. */
  const units: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/.exec(line);
    if (fence) {
      const code: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith(fence[1]!); i++) code.push(lines[i]!);
      units.push(...codeUnits(code, fence[2]!));
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const rows = [line, lines[i + 1]!];
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]!); i++) rows.push(lines[i]!);
      i--;
      units.push(...tableUnits(rows));
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]!); i++) quote.push(inline(lines[i]!.replace(/^\s*>\s?/, '').slice(0, 1000)));
      i--;
      // A quote too long for one message is told line by line.
      if (quote.join('\n').length > MAX - 100) units.push(...quote.map((q) => `<blockquote>${q}</blockquote>`));
      else units.push(`<blockquote>${quote.join('\n')}</blockquote>`);
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      units.push('──────────');
      continue;
    }
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    const item = /^(\s*)[-*+]\s+(?:\[( |x|X)\]\s+)?(.*)$/.exec(line);
    // A line longer than a message is cut at a space before it is formatted, so no tag is cut in two.
    for (let rest = heading ? heading[1]! : item ? item[3]! : line, first = true; first || rest; first = false) {
      let cut = rest.length > MAX - 400 ? rest.lastIndexOf(' ', MAX - 400) : rest.length;
      if (cut <= 0) cut = Math.min(rest.length, MAX - 400);
      const piece = inline(rest.slice(0, cut));
      rest = rest.slice(cut).trimStart();
      if (heading) units.push(`<b>${piece}</b>`);
      else if (item) units.push(`${' '.repeat(Math.min(item[1]!.length, 8))}${first ? (item[2] === undefined ? '•' : item[2] === ' ' ? '☐' : '☑') : ' '} ${piece}`);
      else units.push(piece);
    }
  }
  const out: string[] = [];
  let message = '';
  for (const unit of units) {
    if (message && message.length + unit.length + 1 > MAX) {
      out.push(message);
      message = '';
    }
    message = message ? `${message}\n${unit}` : unit;
  }
  out.push(message);
  return out.map((m) => m.replace(/^\n+|\s+$/g, '').replace(/\n{3,}/g, '\n\n')).filter(Boolean);
}
