// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition } from '@servix/ai';

const TTL_MS = 60 * 60_000;
const seen = new Map<string, { at: number; version: string | null }>();

const numbers = (v: string) => /(\d+)\.(\d+)\.(\d+)/.exec(v)?.slice(1).map(Number) ?? null;

/** Whether release `a` is newer than what `b` (a program's own version line) says is installed. Unreadable = not newer. */
export function newer(a: string, b: string): boolean {
  const x = numbers(a);
  const y = numbers(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
}

async function ask(url: string, field: string): Promise<string | null> {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'servix' }, signal: AbortSignal.timeout(8_000) });
  if (!r.ok) return null;
  const v = ((await r.json()) as Record<string, unknown>)[field];
  return typeof v === 'string' && numbers(v) ? v.replace(/^v/, '') : null;
}

async function askUrl(spec: { url: string; field?: string; pattern?: string }): Promise<string | null> {
  const r = await fetch(spec.url, {
    headers: { accept: spec.field ? 'application/json' : 'text/plain, */*', 'user-agent': 'servix' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!r.ok) return null;
  let v: unknown;
  if (spec.field) {
    v = ((await r.json()) as Record<string, unknown>)[spec.field];
  } else {
    const text = await r.text();
    v = spec.pattern ? new RegExp(spec.pattern).exec(text)?.[1] : text.trim().split('\n')[0];
  }
  return typeof v === 'string' && numbers(v) ? v.trim().replace(/^v/, '') : null;
}

/**
 * The newest release of a tool as its maker announces it (the npm registry, GitHub releases, or a manifest URL),
 * asked at most once an hour. null: the tool names no such place, or it could not be reached — then nothing is said about updates.
 */
export async function latestRelease(tool: CliToolDefinition, fresh = false): Promise<string | null> {
  if (!tool.latest) return null;
  const have = seen.get(tool.key);
  if (have && !fresh && Date.now() - have.at < TTL_MS) return have.version;
  const spec = tool.latest;
  const version = await (
    'npm' in spec
      ? ask(`https://registry.npmjs.org/${spec.npm}/latest`, 'version')
      : 'github' in spec
        ? ask(`https://api.github.com/repos/${spec.github}/releases/latest`, 'tag_name')
        : askUrl(spec)
  ).catch(() => null);
  // An answer that failed is asked again soon, and does not wipe what was known.
  seen.set(tool.key, { at: version ? Date.now() : Date.now() - TTL_MS + 5 * 60_000, version: version ?? have?.version ?? null });
  return seen.get(tool.key)!.version;
}
