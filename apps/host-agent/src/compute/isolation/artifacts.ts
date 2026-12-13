import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { link, lstat, open, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { TextDecoder } from 'node:util';
import { assertManagedDirectory, pathAbsent, secureDirectory } from './workspace.js';

export interface InputArtifact { relativePath: string; sha256: string; dataBase64?: string; format?: 'file' | 'tar' }
export interface OutputArtifact { relativePath: string; sha256: string; sizeBytes: number; dataBase64?: string }
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const entryLimit = 4096;

export function safeRelativePath(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 1024 || /[\\\x00-\x1f]/.test(value) ||
      /^[a-z]:/i.test(value) || value.split('/').some(s => !s || s === '.' || s === '..')) {
    throw new Error('Unsafe artifact path');
  }
  return value;
}

async function readBounded(path: string, limit: number): Promise<Buffer> {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit || stat.nlink !== 1) throw new Error('Invalid artifact file or storage limit exceeded');
    const data = Buffer.alloc(stat.size);
    let read = 0;
    while (read < data.length) {
      const { bytesRead } = await file.read(data, read, data.length - read, read);
      if (!bytesRead) throw new Error('Artifact changed during collection');
      read += bytesRead;
    }
    if ((await file.stat()).size !== read) throw new Error('Artifact changed during collection');
    return data;
  } finally { await file.close(); }
}

async function cached(root: string, item: InputArtifact, limit: number) {
  if (!/^[a-f0-9]{64}$/.test(item.sha256)) throw new Error('Expected SHA-256 artifact hash');
  const cache = join(root, 'cache', 'sha256');
  await secureDirectory(cache);
  await assertManagedDirectory(join(root, 'cache'));
  await assertManagedDirectory(cache);
  const path = join(cache, item.sha256);
  if (item.dataBase64 !== undefined) {
    if (typeof item.dataBase64 !== 'string' || item.dataBase64.length > Math.ceil(limit / 3) * 4) throw new Error('Artifact exceeds storage limit');
    const bytes = Buffer.from(item.dataBase64, 'base64');
    if (bytes.toString('base64') !== item.dataBase64 || bytes.length > limit || hash(bytes) !== item.sha256) throw new Error('Invalid artifact content');
    if (await pathAbsent(path)) {
      const temp = join(cache, randomUUID());
      await writeFile(temp, bytes, { flag: 'wx', mode: 0o600 });
      try { await link(temp, path).catch(e => { if (e.code !== 'EEXIST') throw e; }); }
      finally { await unlink(temp); }
    }
  }
  const data = await readBounded(path, Math.min(limit, 64 * 1024 ** 2));
  if (hash(data) !== item.sha256) throw new Error('Cached artifact hash mismatch');
  return data;
}

/** Only ordinary files and directories from an uncompressed POSIX tar are supported. */
function* tarEntries(tar: Buffer) {
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  for (let pos = 0; pos + 512 <= tar.length;) {
    const header = tar.subarray(pos, pos + 512);
    if (header.every(v => v === 0)) {
      if (tar.subarray(pos).some(v => v !== 0)) throw new Error('Invalid tar trailer');
      return;
    }
    const field = (start: number, length: number) => {
      const part = header.subarray(start, start + length);
      const end = part.indexOf(0);
      return utf8.decode(end < 0 ? part : part.subarray(0, end));
    };
    const octal = (start: number, length: number) => {
      const value = field(start, length).trim();
      if (!/^[0-7]+$/.test(value)) throw new Error('Invalid tar number');
      return parseInt(value, 8);
    };
    const sum = header.reduce((n, b, i) => n + (i >= 148 && i < 156 ? 32 : b), 0);
    if (sum !== octal(148, 8)) throw new Error('Invalid tar checksum');
    const type = header[156];
    const directory = type === 53;
    if (!directory && type !== 0 && type !== 48) throw new Error('Unsupported tar entry type');
    const prefix = field(345, 155);
    const name = (prefix ? prefix + '/' : '') + field(0, 100);
    const relativePath = safeRelativePath(directory ? name.replace(/\/$/, '') : name);
    const size = octal(124, 12);
    pos += 512;
    if (pos + size > tar.length || (directory && size)) throw new Error('Invalid tar entry length');
    yield { relativePath, directory, data: tar.subarray(pos, pos + size) };
    pos += Math.ceil(size / 512) * 512;
  }
  throw new Error('Missing tar trailer');
}

export async function stageArtifacts(root: string, inputs: string, items: InputArtifact[], limit: number) {
  let remaining = limit;
  let count = 0;
  for (const item of items) {
    const name = safeRelativePath(item.relativePath);
    const bytes = await cached(root, item, remaining);
    const archive = item.format === 'tar';
    const entries = archive ? tarEntries(bytes) : [{ relativePath: name, directory: false, data: bytes }];
    for (const entry of entries) {
      if (++count > entryLimit || entry.data.length > remaining) throw new Error('Input artifact limit exceeded');
      remaining -= entry.data.length;
      const target = join(inputs, ...(archive ? [name] : []), entry.relativePath);
      await secureDirectory(entry.directory ? target : dirname(target), 0o755);
      if (!entry.directory) await writeFile(target, entry.data, { flag: 'wx', mode: 0o444 });
    }
  }
  return limit - remaining;
}

/** Call only after the container has exited and while holding the allocation operation lock. */
export async function collectOutputManifest(
  outputs: string,
  limit: number,
  opts?: { includeContent?: boolean; maxContentBytes?: number },
) {
  const files: OutputArtifact[] = [];
  let remaining = limit;
  let contentBudget = opts?.includeContent ? Math.min(limit, opts.maxContentBytes ?? 2 * 1024 * 1024) : 0;
  let count = 0;
  async function walk(dir: string, prefix: string) {
    if (await realpath(dir) !== dir) throw new Error('Unsafe output directory');
    for (const name of (await readdir(dir)).sort()) {
      const relativePath = safeRelativePath(prefix + name);
      if (++count > entryLimit) throw new Error('Output entry limit exceeded');
      const path = join(dir, name);
      const stat = await lstat(path);
      if (stat.isDirectory()) { await walk(path, relativePath + '/'); continue; }
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > remaining) throw new Error('Unsafe output file or storage limit exceeded');
      const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
      try {
        const opened = await file.stat();
        if (opened.ino !== stat.ino || opened.dev !== stat.dev || !opened.isFile()) throw new Error('Output file changed');
        const digest = createHash('sha256');
        const captureContent = Boolean(opts?.includeContent && stat.size <= contentBudget);
        const chunks: Buffer[] = [];
        let sizeBytes = 0;
        const buffer = Buffer.alloc(64 * 1024);
        while (true) {
          const { bytesRead } = await file.read(buffer);
          if (!bytesRead) break;
          sizeBytes += bytesRead;
          if (sizeBytes > remaining) throw new Error('Output exceeds storage limit');
          const chunk = buffer.subarray(0, bytesRead);
          digest.update(chunk);
          if (captureContent) chunks.push(Buffer.from(chunk));
        }
        remaining -= sizeBytes;
        const artifact: OutputArtifact = { relativePath, sha256: digest.digest('hex'), sizeBytes };
        if (captureContent && sizeBytes <= contentBudget) {
          contentBudget -= sizeBytes;
          artifact.dataBase64 = Buffer.concat(chunks).toString('base64');
        }
        files.push(artifact);
      } finally { await file.close(); }
    }
  }
  await walk(outputs, '');
  return files.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0);
}
