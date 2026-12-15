// Author: RAUSHAN KUMAR CHAUDHARY
import { AgentError } from '../http.js';
import { hostCmd } from './cmd.js';

/**
 * smb.conf, edited line by line: comments, unknown options and other shares
 * stay exactly as they are. Keys compare the way Samba does (case and spaces
 * ignored), and synonyms are folded so an old "writable" never contradicts a
 * new "read only".
 */
export interface ConfEntry {
  line: number;
  key: string;
  value: string;
}
export interface ConfSection {
  name: string;
  header: number;
  /** Last line that belongs to the section (before the next header). */
  end: number;
  entries: ConfEntry[];
}

export const normKey = (k: string) => k.toLowerCase().replace(/\s+/g, '');

/** Synonym → canonical key; `invert` = the synonym means the opposite (writable = !read only). */
const SYNONYMS: Record<string, { key: string; invert?: boolean }> = {
  writable: { key: 'readonly', invert: true },
  writeable: { key: 'readonly', invert: true },
  write: { key: 'readonly', invert: true },
  browsable: { key: 'browseable' },
  public: { key: 'guestok' },
  allowhosts: { key: 'hostsallow' },
  denyhosts: { key: 'hostsdeny' },
  directory: { key: 'path' },
};

export function parseConf(text: string): { lines: string[]; sections: ConfSection[] } {
  const lines = text.split('\n');
  const sections: ConfSection[] = [];
  let cur: ConfSection | null = null;
  lines.forEach((raw, i) => {
    const l = raw.trim();
    const h = /^\[([^\]]+)\]\s*$/.exec(l);
    if (h) {
      if (cur) cur.end = i - 1;
      cur = { name: h[1]!.trim(), header: i, end: lines.length - 1, entries: [] };
      sections.push(cur);
      return;
    }
    if (!cur || !l || l.startsWith('#') || l.startsWith(';')) return;
    const eq = l.indexOf('=');
    if (eq < 1) return;
    cur.entries.push({ line: i, key: normKey(l.slice(0, eq)), value: l.slice(eq + 1).trim() });
  });
  return { lines, sections };
}

export const findSection = (sections: ConfSection[], name: string) => sections.find((s) => s.name.toLowerCase() === name.toLowerCase());

const truthy = (v: string) => /^(yes|true|1|on)$/i.test(v.trim());

/** Read a key with synonyms folded in (last definition wins, like Samba). */
export function getKey(s: ConfSection | undefined, key: string): string | undefined {
  if (!s) return undefined;
  const k = normKey(key);
  let out: string | undefined;
  for (const e of s.entries) {
    if (e.key === k) out = e.value;
    const syn = SYNONYMS[e.key];
    if (syn?.key === k) out = syn.invert ? (truthy(e.value) ? 'no' : 'yes') : e.value;
  }
  return out;
}

export const getBool = (s: ConfSection | undefined, key: string, fallback: boolean) => {
  const v = getKey(s, key);
  return v === undefined ? fallback : truthy(v);
};

/**
 * Set (string) or remove (null) keys in a section, creating it at the end when
 * missing. `display` gives the spelling written for new keys ("read only").
 */
export function setKeys(text: string, section: string, updates: [display: string, value: string | null][]): string {
  const { lines, sections } = parseConf(text);
  const sec = findSection(sections, section);
  if (!sec) {
    const body = updates.filter(([, v]) => v !== null).map(([k, v]) => `   ${k} = ${v}`);
    const trimmed = lines.join('\n').replace(/\n*$/, '');
    return `${trimmed}\n\n[${section}]\n${body.join('\n')}\n`;
  }
  const drop = new Set<number>();
  const replace = new Map<number, string>();
  const add: string[] = [];
  for (const [display, value] of updates) {
    const k = normKey(display);
    // The canonical key plus every synonym that maps onto it.
    const hits = sec.entries.filter((e) => e.key === k || SYNONYMS[e.key]?.key === k);
    hits.forEach((e) => drop.add(e.line));
    if (value === null) continue;
    const first = hits[0];
    if (first) {
      drop.delete(first.line);
      const indent = /^\s*/.exec(lines[first.line]!)?.[0] ?? '   ';
      replace.set(first.line, `${indent}${display} = ${value}`);
    } else add.push(`   ${display} = ${value}`);
  }
  const lastEntry = sec.entries.at(-1)?.line ?? sec.header;
  const out: string[] = [];
  lines.forEach((l, i) => {
    if (!drop.has(i)) out.push(replace.get(i) ?? l);
    if (i === lastEntry) out.push(...add);
  });
  return out.join('\n');
}

export function removeSection(text: string, section: string): string {
  const { lines, sections } = parseConf(text);
  const sec = findSection(sections, section);
  if (!sec) return text;
  // Keep trailing blank/comment lines that belong to the next section's preamble out of it.
  let end = sec.end;
  while (end > sec.header && !lines[end]!.trim()) end--;
  return [...lines.slice(0, sec.header), ...lines.slice(end + 1)].join('\n').replace(/\n{3,}/g, '\n\n');
}

export function renameSection(text: string, from: string, to: string): string {
  const { lines, sections } = parseConf(text);
  const sec = findSection(sections, from);
  if (!sec) return text;
  lines[sec.header] = lines[sec.header]!.replace(/\[[^\]]+\]/, `[${to}]`);
  return lines.join('\n');
}

// ── File I/O on the host ──

let cachedPath: string | null = null;
/** The smb.conf the installed smbd reads (`smbd -b` → CONFIGFILE). */
export async function confPath(): Promise<string> {
  if (cachedPath) return cachedPath;
  const r = await hostCmd(['smbd', '-b']);
  cachedPath = /CONFIGFILE:\s*(\S+)/.exec(r.out)?.[1] ?? '/etc/samba/smb.conf';
  return cachedPath;
}

export async function readConf(): Promise<string> {
  const r = await hostCmd(['cat', await confPath()]);
  if (r.code !== 0) throw new AgentError(503, 'SMB_NO_CONFIG', 'smb.conf could not be read — is Samba installed?');
  return r.out;
}

/**
 * Replace smb.conf: backup, write, validate with testparm, reload smbd.
 * A config testparm rejects is rolled back and the error returned.
 */
export async function writeConf(text: string): Promise<void> {
  const path = await confPath();
  const body = text.endsWith('\n') ? text : `${text}\n`;
  await hostCmd(['cp', '-p', path, `${path}.servix.bak`]);
  const w = await hostCmd(['sh', '-c', 'cat > "$1.servix.tmp" && mv "$1.servix.tmp" "$1"', 'write', path], 15_000, body);
  if (w.code !== 0) throw new AgentError(500, 'SMB_WRITE_FAILED', `Could not write ${path}: ${w.err.trim()}`);
  const t = await hostCmd(['testparm', '-s', '--suppress-prompt', path], 20_000);
  const bad = t.code !== 0 || /Unknown parameter encountered|Ignoring unknown parameter|Error loading services/i.test(t.err);
  if (bad) {
    // Copied, not moved: the copy of the last good file stays next to it.
    await hostCmd(['cp', '-p', `${path}.servix.bak`, path]);
    const why = t.err.split('\n').filter((l) => /unknown|error|invalid/i.test(l)).slice(0, 3).join(' ');
    throw new AgentError(422, 'SMB_INVALID_CONFIG', `Samba rejected the configuration${why ? `: ${why}` : ''}`);
  }
  await hostCmd(['smbcontrol', 'smbd', 'reload-config'], 15_000);
}
