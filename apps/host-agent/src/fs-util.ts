// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { readdir, readFile, readlink } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { env } from './env.js';

const exec = promisify(execFile);

/** Trimmed file content, or null when missing/unreadable. */
export async function read(path: string): Promise<string | null> {
  try {
    return (await readFile(path, 'utf8')).trim();
  } catch {
    return null;
  }
}

export const readNum = async (path: string): Promise<number | null> => {
  const v = await read(path);
  const n = v == null ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

export const list = (dir: string) => readdir(dir).catch(() => [] as string[]);
export const link = (path: string) => readlink(path).catch(() => '');

/** A file on the host's root filesystem (mounted read-only). */
export const host = (path: string) => join(env.hostRoot, path);

/** Run a host tool with a timeout; null when it is missing or fails. */
export async function run(cmd: string, args: string[], timeout = 8000): Promise<string | null> {
  try {
    return (await exec(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024 })).stdout;
  } catch (err) {
    // smartctl exits non-zero for warnings but still prints JSON.
    const out = (err as { stdout?: string }).stdout;
    return out ? out : null;
  }
}
