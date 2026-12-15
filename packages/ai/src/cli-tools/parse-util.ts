// Author: RAUSHAN KUMAR CHAUDHARY
import type { ParsedOutput } from '../cli-types.js';

/** JSON object from a line, or null for anything else (banners, blank lines). */
export function json(line: string): Record<string, any> | null {
  const t = line.trim();
  if (!t.startsWith('{')) return null;
  try {
    return JSON.parse(t) as Record<string, any>;
  } catch {
    return null;
  }
}

export const clip = (s: unknown, n = 600): string => {
  const t = typeof s === 'string' ? s : s === undefined || s === null ? '' : JSON.stringify(s);
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

/** "Bash: npm test" · "Edit: src/app.ts" — the short form of a tool call. */
export function toolLine(name: string, input: Record<string, any> | undefined): string {
  const i = input ?? {};
  const hint =
    i.command ??
    i.CommandLine ??
    i.cmd ??
    i.file_path ??
    i.TargetFile ??
    i.AbsolutePath ??
    i.filePath ??
    i.file ??
    i.path ??
    i.DirectoryPath ??
    i.SearchPath ??
    i.SearchDirectory ??
    i.pattern ??
    i.glob ??
    i.url ??
    i.Url ??
    i.query ??
    i.Query ??
    i.description ??
    i.reason ??
    '';
  return `${name}${hint ? `: ${clip(hint, 200)}` : ''}`;
}

/** Plain-text output: every non-empty line is text. */
export const plain = (line: string): ParsedOutput =>
  line.trim() ? { events: [{ kind: 'text', text: clip(line, 2000) }] } : { events: [] };
