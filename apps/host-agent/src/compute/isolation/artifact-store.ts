import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { link, lstat, mkdir, open, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { assertManagedDirectory, isSafeStorageRoot, pathAbsent, secureDirectory } from './workspace.js';

const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
const UPLOAD_ID_RE = /^[a-zA-Z0-9_-]{8,96}$/;

export function validateSha256(value: unknown): string {
  if (typeof value !== 'string' || !SHA256_HEX_RE.test(value)) {
    throw new Error('Expected valid 64-char hex sha256 digest');
  }
  return value;
}

export function validateUploadId(value: unknown): string {
  if (typeof value !== 'string' || !UPLOAD_ID_RE.test(value)) {
    throw new Error('Expected valid uploadId');
  }
  return value;
}

async function computeFileSha256(path: string): Promise<{ sha256: string; sizeBytes: number }> {
  const fh = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const st = await fh.stat();
    if (!st.isFile() || st.nlink !== 1) throw new Error('Unsafe artifact file');
    const hash = createHash('sha256');
    const buf = Buffer.alloc(64 * 1024);
    let total = 0;
    while (true) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, null);
      if (!bytesRead) break;
      total += bytesRead;
      hash.update(buf.subarray(0, bytesRead));
    }
    return { sha256: hash.digest('hex'), sizeBytes: total };
  } finally {
    await fh.close();
  }
}

/**
 * Streaming, chunked, resumable, content-addressed artifact store inside approved Compute roots.
 * Avoids loading large binaries into Node/API RAM or PostgreSQL.
 */
export class ComputeArtifactStore {
  private async ensureStoreDirs(root: string): Promise<{ cacheDir: string; partialDir: string }> {
    if (!isSafeStorageRoot(root)) throw new Error('Unsafe storage root');
    await secureDirectory(root, 0o755);
    await assertManagedDirectory(root);
    const cacheBase = join(root, 'cache');
    const cacheDir = join(cacheBase, 'sha256');
    const partialDir = join(cacheBase, 'partial');
    await secureDirectory(cacheDir);
    await secureDirectory(partialDir);
    await assertManagedDirectory(cacheBase);
    await assertManagedDirectory(cacheDir);
    await assertManagedDirectory(partialDir);
    return { cacheDir, partialDir };
  }

  async getStatus(root: string, sha256: string, uploadId?: string): Promise<{ cached: boolean; sizeBytes: number; partialBytes: number }> {
    validateSha256(sha256);
    const { cacheDir, partialDir } = await this.ensureStoreDirs(root);
    const target = join(cacheDir, sha256);
    let cached = false;
    let sizeBytes = 0;
    try {
      const st = await lstat(target);
      if (st.isFile() && st.nlink >= 1) {
        cached = true;
        sizeBytes = st.size;
      }
    } catch {
      cached = false;
    }
    let partialBytes = 0;
    if (uploadId) {
      validateUploadId(uploadId);
      const p = join(partialDir, `${uploadId}.part`);
      try {
        const pst = await lstat(p);
        if (pst.isFile() && pst.nlink === 1) partialBytes = pst.size;
      } catch {
        partialBytes = 0;
      }
    }
    return { cached, sizeBytes, partialBytes };
  }

  async deletePartial(root: string, uploadId: string): Promise<void> {
    validateUploadId(uploadId);
    const { partialDir } = await this.ensureStoreDirs(root);
    await rm(join(partialDir, `${uploadId}.part`), { force: true }).catch(() => undefined);
  }

  /**
   * Stream a binary upload chunk sequentially into `partial/<uploadId>.part` starting at `offset`,
   * enforcing byte budget and verifying final SHA-256 before promoting atomically to `sha256/<digest>`.
   */
  async uploadStream(opts: {
    root: string;
    sha256: string;
    uploadId: string;
    offset: number;
    totalBytes: number;
    maxCacheBytes: number;
    maxUploadBytes: number;
    req: IncomingMessage;
  }): Promise<{ sha256: string; sizeBytes: number; bytesReceived: number; complete: boolean }> {
    const sha256 = validateSha256(opts.sha256);
    const uploadId = validateUploadId(opts.uploadId);
    if (!Number.isSafeInteger(opts.offset) || opts.offset < 0 || !Number.isSafeInteger(opts.totalBytes) || opts.totalBytes < 0) {
      throw new Error('Invalid upload offset or totalBytes');
    }
    if (opts.totalBytes > opts.maxUploadBytes) {
      throw new Error(`Artifact size (${opts.totalBytes}) exceeds storage ceiling (${opts.maxUploadBytes})`);
    }
    const { cacheDir, partialDir } = await this.ensureStoreDirs(opts.root);
    const finalPath = join(cacheDir, sha256);
    if (!(await pathAbsent(finalPath))) {
      // Drain incoming stream safely and deduplicate immediately via cache hit
      opts.req.resume();
      const verified = await computeFileSha256(finalPath);
      if (verified.sha256 === sha256) {
        return { sha256, sizeBytes: verified.sizeBytes, bytesReceived: opts.totalBytes - opts.offset, complete: true };
      }
      await unlink(finalPath).catch(() => undefined);
    }

    const partPath = join(partialDir, `${uploadId}.part`);
    const fh = await open(partPath, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
    let writtenThisCall = 0;
    try {
      const existingStat = await fh.stat();
      if (!existingStat.isFile() || existingStat.nlink !== 1) throw new Error('Unsafe partial artifact file');
      if (opts.offset > existingStat.size) {
        throw new Error(`Upload offset (${opts.offset}) exceeds existing partial size (${existingStat.size})`);
      }
      let pos = opts.offset;
      for await (const rawChunk of opts.req) {
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        if (pos + chunk.length > opts.totalBytes || pos + chunk.length > opts.maxUploadBytes) {
          throw new Error('Artifact upload exceeded declared size or storage limit');
        }
        await fh.write(chunk, 0, chunk.length, pos);
        pos += chunk.length;
        writtenThisCall += chunk.length;
      }
    } finally {
      await fh.close();
    }

    const finalPartStat = await lstat(partPath);
    if (finalPartStat.size < opts.totalBytes) {
      return { sha256, sizeBytes: finalPartStat.size, bytesReceived: writtenThisCall, complete: false };
    }
    if (finalPartStat.size !== opts.totalBytes) {
      await rm(partPath, { force: true }).catch(() => undefined);
      throw new Error('Partial artifact size mismatch');
    }

    const verified = await computeFileSha256(partPath);
    if (verified.sha256 !== sha256) {
      await rm(partPath, { force: true }).catch(() => undefined);
      throw new Error(`Artifact SHA-256 verification failed (expected ${sha256}, got ${verified.sha256})`);
    }

    try {
      await link(partPath, finalPath).catch(async (e: NodeJS.ErrnoException) => {
        if (e.code === 'EEXIST') return;
        await rename(partPath, finalPath);
      });
    } finally {
      await rm(partPath, { force: true }).catch(() => undefined);
    }

    await this.evictCacheIfNeeded(cacheDir, opts.maxCacheBytes, sha256).catch(() => undefined);
    return { sha256, sizeBytes: verified.sizeBytes, bytesReceived: writtenThisCall, complete: true };
  }

  /** Stream a cached SHA-256 artifact out over an HTTP response without full-file RAM buffering. */
  async streamDownload(root: string, sha256: string, offset: number, res: ServerResponse): Promise<void> {
    validateSha256(sha256);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid download offset');
    const { cacheDir } = await this.ensureStoreDirs(root);
    const target = join(cacheDir, sha256);
    const st = await lstat(target);
    if (!st.isFile() || st.nlink < 1) throw new Error('Cached artifact not found');
    if (offset > st.size) throw new Error('Download offset past end of artifact');

    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-length': String(Math.max(0, st.size - offset)),
      'x-servix-sha256': sha256,
      'x-servix-total-bytes': String(st.size),
    });
    if (offset === st.size) {
      res.end();
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const rs = createReadStream(target, { start: offset, highWaterMark: 64 * 1024 });
      rs.on('error', reject);
      res.on('error', reject);
      res.on('finish', resolve);
      rs.pipe(res);
    });
  }

  /** Stream a file into content-addressed cache without buffering full contents in heap. */
  async cacheLocalFileStreaming(root: string, srcPath: string, expectedSha256: string, maxCacheBytes: number): Promise<{ sizeBytes: number }> {
    validateSha256(expectedSha256);
    const { cacheDir } = await this.ensureStoreDirs(root);
    const dest = join(cacheDir, expectedSha256);
    const tmp = join(cacheDir, `.tmp-${randomUUID()}`);
    const src = await open(srcPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    const dst = await open(tmp, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    const hash = createHash('sha256');
    let sizeBytes = 0;
    try {
      const st = await src.stat();
      if (!st.isFile() || st.nlink !== 1) throw new Error('Unsafe source file for artifact cache');
      const buf = Buffer.alloc(64 * 1024);
      while (true) {
        const { bytesRead } = await src.read(buf, 0, buf.length, null);
        if (!bytesRead) break;
        const slice = buf.subarray(0, bytesRead);
        hash.update(slice);
        await dst.write(slice, 0, bytesRead, null);
        sizeBytes += bytesRead;
      }
    } finally {
      await src.close();
      await dst.close();
    }
    if (hash.digest('hex') !== expectedSha256) {
      await rm(tmp, { force: true }).catch(() => undefined);
      throw new Error('Source artifact hash mismatch while caching');
    }
    try {
      await link(tmp, dest).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'EEXIST') throw e;
      });
    } finally {
      await rm(tmp, { force: true }).catch(() => undefined);
    }
    await this.evictCacheIfNeeded(cacheDir, maxCacheBytes, expectedSha256).catch(() => undefined);
    return { sizeBytes };
  }

  private async evictCacheIfNeeded(cacheDir: string, maxCacheBytes: number, preserveDigest: string): Promise<void> {
    const entries = await readdir(cacheDir).catch(() => []);
    const items: Array<{ name: string; path: string; size: number; atimeMs: number }> = [];
    let total = 0;
    for (const name of entries) {
      if (!SHA256_HEX_RE.test(name)) continue;
      const p = join(cacheDir, name);
      const s = await stat(p).catch(() => null);
      if (!s || !s.isFile()) continue;
      total += s.size;
      items.push({ name, path: p, size: s.size, atimeMs: s.atimeMs || s.mtimeMs });
    }
    if (total <= maxCacheBytes) return;
    items.sort((a, b) => a.atimeMs - b.atimeMs);
    for (const item of items) {
      if (total <= maxCacheBytes) break;
      if (item.name === preserveDigest) continue;
      await unlink(item.path).catch(() => undefined);
      total -= item.size;
    }
  }
}
