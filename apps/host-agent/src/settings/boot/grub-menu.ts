// Author: RAUSHAN KUMAR CHAUDHARY
import type { BootEntry } from '@servix/types';

/** One bootable entry in grub.cfg, with every form GRUB_DEFAULT may use to name it. */
export interface GrubMenuEntry extends BootEntry {
  titles: string;
  indexes: string;
}

const KERNEL_OF = /\/(?:vmlinuz|vmlinux|kernel|bzImage)-([^\s/]+)/;

/** Quoted string (or bare word) at the start of `s`. */
function firstWord(s: string): string {
  const m = /^\s*(?:'([^']*)'|"((?:[^"\\]|\\.)*)"|(\S+))/.exec(s);
  return m ? (m[1] ?? m[2]?.replace(/\\(.)/g, '$1') ?? m[3] ?? '') : '';
}

const idOf = (line: string) => /\$menuentry_id_option\s+'([^']+)'/.exec(line)?.[1] ?? /--id[= ]'?([^\s'{]+)/.exec(line)?.[1] ?? null;

/**
 * Walk grub.cfg's menuentry/submenu blocks (brace-nested). Ids, titles and
 * positions are joined with ">" like GRUB_DEFAULT and grub-set-default expect.
 */
export function parseGrubMenu(cfg: string): GrubMenuEntry[] {
  type Frame = { kind: 'submenu'; id: string; title: string; index: number; children: number } | { kind: 'entry'; entry: GrubMenuEntry } | { kind: 'other' };
  const stack: Frame[] = [];
  const out: GrubMenuEntry[] = [];
  let topCount = 0;
  const parentSubmenus = () => stack.filter((f): f is Extract<Frame, { kind: 'submenu' }> => f.kind === 'submenu');
  const nextIndex = () => {
    const subs = parentSubmenus();
    const parent = subs[subs.length - 1];
    return parent ? parent.children++ : topCount++;
  };

  for (const raw of cfg.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(menuentry|submenu)\s+(.*)$/.exec(line);
    if (m && line.endsWith('{')) {
      const title = firstWord(m[2]!);
      const id = idOf(line) ?? title;
      const index = nextIndex();
      const subs = parentSubmenus();
      if (m[1] === 'submenu') {
        stack.push({ kind: 'submenu', id, title, index, children: 0 });
        continue;
      }
      const entry: GrubMenuEntry = {
        id: [...subs.map((s) => s.id), id].join('>'),
        titles: [...subs.map((s) => s.title), title].join('>'),
        indexes: [...subs.map((s) => s.index), index].join('>'),
        title: subs.length ? `${subs.map((s) => s.title).join(' › ')} › ${title}` : title,
        kernel: null,
        options: null,
      };
      out.push(entry);
      stack.push({ kind: 'entry', entry });
      continue;
    }
    const top = stack[stack.length - 1];
    if (top?.kind === 'entry') {
      const k = /^linux(?:efi|16)?\s+(\S+)\s*(.*)$/.exec(line);
      if (k) {
        top.entry.kernel = KERNEL_OF.exec(k[1]!)?.[1] ?? null;
        top.entry.options = k[2]!.replace(/\broot=\S+\s*/, '').replace(/(^|\s)ro(?=\s|$)/, ' ').trim() || null;
      }
    }
    if (line === '}' || line.startsWith('}')) stack.pop();
    else if (line.endsWith('{')) stack.push({ kind: 'other' });
  }
  return out;
}

/** Which entry GRUB_DEFAULT (or saved_entry) names: a position, an id, a title, or ">"-joined paths of those. */
export function resolveGrubDefault(entries: GrubMenuEntry[], value: string | null | undefined): GrubMenuEntry | null {
  const v = (value ?? '0').trim() || '0';
  return (
    entries.find((e) => e.indexes === v || e.id === v || e.titles === v) ??
    // "1" names the whole submenu → its first entry.
    entries.find((e) => e.indexes.startsWith(`${v}>`) || e.id.startsWith(`${v}>`) || e.titles.startsWith(`${v}>`)) ??
    // A bare id/title of a nested entry.
    entries.find((e) => e.id.split('>').pop() === v || e.titles.split('>').pop() === v) ??
    null
  );
}

/** BLS entry files (/boot/loader/entries/*.conf) — Fedora/RHEL GRUB and systemd-boot. */
export function parseBlsEntry(id: string, text: string): BootEntry & { linux: string | null; sortKey: string } {
  const get = (k: string) => new RegExp(`^${k}\\s+(.+)$`, 'm').exec(text)?.[1]?.trim() ?? null;
  const linux = get('linux');
  const version = get('version') ?? (linux ? (KERNEL_OF.exec(linux)?.[1] ?? null) : null);
  return { id, title: get('title') ?? id, kernel: version, options: get('options'), linux, sortKey: get('sort-key') ?? id };
}
