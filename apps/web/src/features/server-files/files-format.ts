// Author: RAUSHAN KUMAR CHAUDHARY
import { Braces, File, FileCode2, FileImage, FileVideo, FileText, Folder, FileArchive, FileTerminal, Settings2, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';

export function bytes(n: number): string {
  if (n < 1000) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1000;
  let i = 0;
  while (v >= 1000 && i < u.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toFixed(1)} ${u[i]}`;
}

export const modified = (iso: string) =>
  `${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

export function iconFor(kind: string, dir: boolean): [LucideIcon, string] {
  if (dir) return [Folder, 'text-amber fill-amber/30'];
  if (/Video/.test(kind)) return [FileVideo, 'text-purple'];
  if (/Image/.test(kind)) return [FileImage, 'text-purple'];
  if (/TypeScript|JavaScript|Python|HTML|CSS/.test(kind)) return [FileCode2, 'text-brand-2'];
  if (/JSON|YAML|TOML|XML/.test(kind)) return [Braces, 'text-amber'];
  if (/Markdown|Text|Log/.test(kind)) return [FileText, 'text-ink'];
  if (/Shell/.test(kind)) return [FileTerminal, 'text-green'];
  if (/Archive/.test(kind)) return [FileArchive, 'text-ink-2'];
  if (/Config|Environment/.test(kind)) return [Settings2, 'text-ink-2'];
  return [File, 'text-ink-2'];
}

export const parentOf = (path: string) => path.replace(/\/[^/]+$/, '') || '/';
export const nameOf = (path: string) => path.split('/').pop() || path;
export const join = (dir: string, name: string) => `${dir === '/' ? '' : dir}/${name}`;

/** Editor language from the file name. */
export type Lang = 'markdown' | 'json' | 'javascript' | 'typescript' | 'yaml' | 'python' | 'html' | 'css' | 'plain';
export function langOf(name: string): Lang {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'md') return 'markdown';
  if (ext === 'json') return 'json';
  if (['js', 'mjs', 'cjs', 'jsx'].includes(ext)) return 'javascript';
  if (['ts', 'tsx', 'mts'].includes(ext)) return 'typescript';
  if (['yml', 'yaml'].includes(ext)) return 'yaml';
  if (ext === 'py') return 'python';
  if (['html', 'htm'].includes(ext)) return 'html';
  if (ext === 'css') return 'css';
  return 'plain';
}
export const LANG_LABEL: Record<Lang, string> = { get markdown() { return t('Markdown'); }, json: 'JSON', get javascript() { return t('JavaScript'); }, get typescript() { return t('TypeScript'); }, yaml: 'YAML', get python() { return t('Python'); }, html: 'HTML', css: 'CSS', get plain() { return t('Plain Text'); } };
