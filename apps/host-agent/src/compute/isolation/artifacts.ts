// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, lstat, open, readdir, realpath, unlink } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
import { TextDecoder } from 'node:util';
import { ComputeArtifactStore } from './artifact-store.js';
import { assertManagedDirectory, secureDirectory } from './workspace.js';

export interface InputArtifact {
  relativePath: string;
  sha256: string;
  dataBase64?: string;
  format?: 'file' | 'tar';
  transferMode?: 'inline' | 'stream' | 'cached';
}
export interface OutputArtifact {
  relativePath: string;
  sha256: string;
  sizeBytes: number;
  dataBase64?: string;
  storageRef?: string;
}
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const entryLimit = 4096;

export function safeRelativePath(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 1024 || /[\\\p{Cc}]/u.test(value) ||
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

async function copyCachedFileStreaming(srcPath: string, dstPath: string, expectedSha256: string, limit: number): Promise<number> {
  const src = await open(srcPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let dst: Awaited<ReturnType<typeof open>> | null = null;
  const digest = createHash('sha256');
  let total = 0;
  try {
    const st = await src.stat();
    if (!st.isFile() || st.size > limit || st.nlink < 1) throw new Error('Invalid artifact file or storage limit exceeded');
    dst = await open(dstPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o444);
    const buf = Buffer.alloc(64 * 1024);
    while (true) {
      const { bytesRead } = await src.read(buf, 0, buf.length, null);
      if (!bytesRead) break;
      total += bytesRead;
      if (total > limit) throw new Error('Input artifact limit exceeded');
      const slice = buf.subarray(0, bytesRead);
      digest.update(slice);
      await dst.writeFile(slice);
    }
    if (digest.digest('hex') !== expectedSha256) throw new Error('Cached artifact hash mismatch');
    await dst.chmod(0o444);
    return total;
  } catch (err) {
    if (dst) await unlink(dstPath).catch(() => undefined);
    throw err;
  } finally {
    await src.close();
    if (dst) await dst.close().catch(() => undefined);
  }
}

async function ensureCachedPath(root: string, item: InputArtifact, limit: number, maxCacheBytes: number): Promise<{ path: string; sizeBytes: number }> {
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
    await new ComputeArtifactStore().uploadStream({
      root, sha256: item.sha256, uploadId: `inline-${randomUUID()}`, offset: 0,
      totalBytes: bytes.length, maxUploadBytes: limit, maxCacheBytes, req: Readable.from([bytes]),
    });
  }
  const st = await lstat(path);
  if (!st.isFile() || st.size > limit || st.nlink < 1) throw new Error('Invalid artifact file or storage limit exceeded');
  return { path, sizeBytes: st.size };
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

export async function stageArtifacts(root: string, inputs: string, items: InputArtifact[], limit: number, maxCacheBytes = 2 * 1024 ** 3) {
  // The private inputs root is owned by the container user. Below it, the
  // agent's umask must not hide staged files or prevent directory traversal.
  const prepared = new Set<string>();
  async function inputDirectory(path: string) {
    await secureDirectory(path, 0o755);
    for (let dir = path; dir !== inputs && !prepared.has(dir); dir = dirname(dir)) {
      if (!dir.startsWith(inputs + '/')) throw new Error('Invalid input directory');
      await chmod(dir, 0o755);
      prepared.add(dir);
    }
  }
  let remaining = limit;
  let count = 0;
  for (const item of items) {
    const name = safeRelativePath(item.relativePath);
    const cachedRef = await ensureCachedPath(root, item, remaining, maxCacheBytes);
    const archive = item.format === 'tar';
    if (!archive) {
      if (++count > entryLimit) throw new Error('Input artifact limit exceeded');
      const target = join(inputs, name);
      await inputDirectory(dirname(target));
      const copied = await copyCachedFileStreaming(cachedRef.path, target, item.sha256, remaining);
      remaining -= copied;
      continue;
    }
    const bytes = await readBounded(cachedRef.path, Math.min(remaining, 64 * 1024 ** 2));
    if (hash(bytes) !== item.sha256) throw new Error('Cached artifact hash mismatch');
    for (const entry of tarEntries(bytes)) {
      if (++count > entryLimit || entry.data.length > remaining) throw new Error('Input artifact limit exceeded');
      remaining -= entry.data.length;
      const target = join(inputs, name, entry.relativePath);
      await inputDirectory(entry.directory ? target : dirname(target));
      if (!entry.directory) {
        const file = await open(target, 'wx', 0o444);
        try {
          await file.writeFile(entry.data);
          await file.chmod(0o444);
        } finally { await file.close(); }
      }
    }
  }
  return limit - remaining;
}

/** Call only after the container has exited and while holding the allocation operation lock. */
export async function collectOutputManifest(
  outputs: string,
  limit: number,
  opts?: { includeContent?: boolean; maxContentBytes?: number; cacheRoot?: string; maxCacheBytes?: number; durable?: boolean },
) {
  const files: OutputArtifact[] = [];
  const store = opts?.cacheRoot ? new ComputeArtifactStore() : null;
  let remaining = limit;
  let contentBudget = opts?.includeContent ? Math.min(limit, opts.maxContentBytes ?? 64 * 1024) : 0;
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
      let shaHex = '';
      let sizeBytes = 0;
      const captureContent = Boolean(opts?.includeContent && stat.size <= contentBudget);
      const chunks: Buffer[] = [];
      try {
        const opened = await file.stat();
        if (opened.ino !== stat.ino || opened.dev !== stat.dev || !opened.isFile()) throw new Error('Output file changed');
        const digest = createHash('sha256');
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
        shaHex = digest.digest('hex');
      } finally { await file.close(); }

      remaining -= sizeBytes;
      const artifact: OutputArtifact = { relativePath, sha256: shaHex, sizeBytes };
      if (captureContent && sizeBytes <= contentBudget) {
        contentBudget -= sizeBytes;
        artifact.dataBase64 = Buffer.concat(chunks).toString('base64');
      } else if (store && opts?.cacheRoot && opts?.includeContent !== undefined && sizeBytes > 0) {
        // Large outputs (or explicit cache requests) stream into disk-backed CAS instead of RAM/DB blobs
        await store.cacheLocalFileStreaming(opts.cacheRoot, path, shaHex, opts.maxCacheBytes ?? 2 * 1024 ** 3, opts.durable);
        artifact.storageRef = `agent-sha256:${shaHex}`;
      }
      files.push(artifact);
    }
  }
  await walk(outputs, '');
  return files.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0);
}
