// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../env.js';

const MAX_BYTES = 10 * 1024 * 1024;
const KEEP = 10;
const dirFor = (path: string) => join(env.stateDir, 'versions', createHash('sha1').update(path).digest('hex'));

export interface Version {
  id: string;
  at: string;
  size: number;
  reason: string;
}

/** Keep a copy of a file before it is overwritten or deleted (files up to 10 MB, last 10). */
export async function snapshot(path: string, real: string, reason: string): Promise<void> {
  const s = await stat(real).catch(() => null);
  if (!s?.isFile() || s.size > MAX_BYTES) return;
  const dir = dirFor(path);
  await mkdir(dir, { recursive: true });
  const id = `${Date.now()}`;
  await copyFile(real, join(dir, id));
  await writeFile(join(dir, `${id}.json`), JSON.stringify({ path, at: new Date().toISOString(), size: s.size, reason }));
  const all = (await readdir(dir)).filter((f) => /^\d+$/.test(f)).sort();
  for (const old of all.slice(0, Math.max(0, all.length - KEEP))) {
    await rm(join(dir, old), { force: true });
    await rm(join(dir, `${old}.json`), { force: true });
  }
}

export async function listVersions(path: string): Promise<Version[]> {
  const dir = dirFor(path);
  const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith('.json'));
  const out = await Promise.all(files.map(async (f) => ({ id: f.replace('.json', ''), ...(JSON.parse(await readFile(join(dir, f), 'utf8')) as Omit<Version, 'id'>) })));
  return out.sort((a, b) => b.id.localeCompare(a.id));
}

export async function versionFile(path: string, id: string): Promise<string | null> {
  if (!/^\d+$/.test(id)) return null;
  const f = join(dirFor(path), id);
  return (await stat(f).catch(() => null)) ? f : null;
}
