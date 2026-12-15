// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { link, lstat, open, readdir, rename, rm, unlink } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import type { Readable } from 'node:stream';
import { dirname, join } from 'node:path';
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
  // Every runtime and the upload endpoint share a cache, even with separate store instances.
  private static readonly writers = new Map<string, number>();
  private static accounting = Promise.resolve();

  private async withAccounting<T>(fn: () => Promise<T>): Promise<T> {
    const previous = ComputeArtifactStore.accounting;
    let unlock!: () => void;
    ComputeArtifactStore.accounting = new Promise<void>((resolve) => { unlock = resolve; });
    await previous;
    try {
      return await fn();
    } finally {
      unlock();
    }
  }

  private async reserveSpace(cacheDir: string, partialDir: string, partPath: string, size: number, limit: number) {
    return this.withAccounting(async () => {
      const writers = ComputeArtifactStore.writers;
      if (writers.has(partPath)) throw new Error('Artifact upload is already in progress');
      let reserved = size;
      // Durable results use the same storage budget but are never LRU candidates.
      const results = join(dirname(dirname(cacheDir)), 'results');
      for (const name of await readdir(results)) {
        if (!SHA256_HEX_RE.test(name)) continue;
        const stat = await lstat(join(results, name));
        if (!stat.isFile() || stat.nlink !== 1) throw new Error('Unsafe result file');
        reserved += stat.size;
        if (reserved > limit) throw new Error('Artifact capacity reserved for durable results');
      }
      for (const [path, bytes] of writers) if (path.startsWith(partialDir + '/')) reserved += bytes;
      for (const name of await readdir(partialDir)) {
        const path = join(partialDir, name);
        if (!name.endsWith('.part') || writers.has(path) || path === partPath) continue;
        const info = await lstat(path).catch((err: NodeJS.ErrnoException) => {
          if (err.code !== 'ENOENT') throw err;
          return null;
        });
        if (!info?.isFile()) continue;
        if (Date.now() - info.mtimeMs > 24 * 60 * 60_000) await rm(path, { force: true });
        else reserved += info.size;
      }
      if (reserved > limit) throw new Error('Artifact cache capacity exceeded by partial uploads');
      await this.evictCacheIfNeeded(cacheDir, limit - reserved);
      writers.set(partPath, size);
    });
  }

  // A read-only CAS entry is a retained output. Persist its timestamp across
  // agent restarts and serialize promotion with eviction, including cache hits.
  private async retain(path: string, size: number) {
    await this.withAccounting(async () => {
      const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
      try {
        const st = await file.stat();
        if (!st.isFile() || st.nlink !== 1 || st.size !== size) throw new Error('Invalid retained artifact');
        await file.chmod(0o400);
        const now = new Date();
        await file.utimes(now, now);
        await file.sync();
      } finally {
        await file.close();
      }
    });
  }

  private async ensureStoreDirs(root: string): Promise<{ cacheDir: string; partialDir: string; results: string }> {
    if (!isSafeStorageRoot(root)) throw new Error('Unsafe storage root');
    await secureDirectory(root, 0o755);
    await assertManagedDirectory(root);
    const results = join(root, 'results');
    await secureDirectory(results);
    await assertManagedDirectory(results);
    const cacheBase = join(root, 'cache');
    const cacheDir = join(cacheBase, 'sha256');
    const partialDir = join(cacheBase, 'partial');
    await secureDirectory(cacheDir);
    await secureDirectory(partialDir);
    await assertManagedDirectory(cacheBase);
    await assertManagedDirectory(cacheDir);
    await assertManagedDirectory(partialDir);
    return { cacheDir, partialDir, results };
  }

  private async readPath(root: string, sha256: string, durable: boolean) {
    const { cacheDir, results } = await this.ensureStoreDirs(root);
    const result = join(results, sha256);
    // Older installations retained outputs only in the cache.
    if (durable && !await pathAbsent(result)) return result;
    return join(cacheDir, sha256);
  }

  private async syncDirectory(path: string) {
    const dir = await open(path, constants.O_DIRECTORY | constants.O_RDONLY | constants.O_NOFOLLOW);
    try { await dir.sync(); } finally { await dir.close(); }
  }

  async getStatus(root: string, sha256: string, uploadId?: string, verify = false, durable = false): Promise<{ cached: boolean; sizeBytes: number; partialBytes: number }> {
    validateSha256(sha256);
    const target = await this.readPath(root, sha256, durable);
    const partialDir = join(root, 'cache', 'partial');
    let cached = false;
    let sizeBytes = 0;
    try {
      const st = await lstat(target);
      if (st.isFile() && st.nlink >= 1) {
        cached = !verify || (await computeFileSha256(target)).sha256 === sha256;
        if (cached) sizeBytes = st.size;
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
    const path = join(partialDir, `${uploadId}.part`);
    if (ComputeArtifactStore.writers.has(path)) throw new Error('Artifact upload is in progress');
    await rm(path, { force: true });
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
    retainOutput?: boolean;
    durable?: boolean;
    req: Readable;
  }): Promise<{ sha256: string; sizeBytes: number; bytesReceived: number; complete: boolean; retained?: boolean; durable?: boolean }> {
    const sha256 = validateSha256(opts.sha256);
    const uploadId = validateUploadId(opts.uploadId);
    if (!Number.isSafeInteger(opts.offset) || opts.offset < 0 || !Number.isSafeInteger(opts.totalBytes) || opts.totalBytes < 0) {
      throw new Error('Invalid upload offset or totalBytes');
    }
    if (!Number.isSafeInteger(opts.maxCacheBytes) || opts.totalBytes > opts.maxCacheBytes ||
        opts.offset > opts.totalBytes || !Number.isSafeInteger(opts.maxUploadBytes) || opts.totalBytes > opts.maxUploadBytes) {
      throw new Error(`Artifact size (${opts.totalBytes}) exceeds storage ceiling (${opts.maxUploadBytes})`);
    }
    if (opts.durable && !opts.retainOutput) throw new Error('Only retained results may be durable');
    const { cacheDir, partialDir, results } = await this.ensureStoreDirs(opts.root);
    const finalPath = join(opts.durable ? results : cacheDir, sha256);
    if (!(await pathAbsent(finalPath))) {
      // Drain incoming stream safely and deduplicate immediately via cache hit
      const verified = await computeFileSha256(finalPath);
      if (verified.sha256 === sha256) {
        if (verified.sizeBytes !== opts.totalBytes) throw new Error('Artifact size mismatch');
        if (opts.retainOutput) await this.retain(finalPath, verified.sizeBytes);
        if (opts.durable) {
          await this.syncDirectory(results);
          await this.syncDirectory(opts.root);
        }
        opts.req.resume();
        return { sha256, sizeBytes: verified.sizeBytes, bytesReceived: opts.totalBytes - opts.offset, complete: true, retained: opts.retainOutput, durable: opts.durable };
      }
      await unlink(finalPath).catch(() => undefined);
    }

    const partPath = join(partialDir, `${uploadId}.part`);
    await this.reserveSpace(cacheDir, partialDir, partPath, opts.totalBytes, opts.maxCacheBytes);
    try {
      const fh = await open(partPath, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
      let writtenThisCall = 0;
      try {
        const existingStat = await fh.stat();
        if (!existingStat.isFile() || existingStat.nlink !== 1) throw new Error('Unsafe partial artifact file');
        if (opts.offset !== existingStat.size) {
          throw new Error(`Upload offset (${opts.offset}) differs from existing partial size (${existingStat.size})`);
        }
        let pos = opts.offset;
        for await (const rawChunk of opts.req) {
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          if (pos + chunk.length > opts.totalBytes || pos + chunk.length > opts.maxUploadBytes) {
            throw new Error('Artifact upload exceeded declared size or storage limit');
          }
          const { bytesWritten } = await fh.write(chunk, 0, chunk.length, pos);
          if (bytesWritten !== chunk.length) throw new Error('Incomplete artifact write');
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

      if (opts.durable) {
        // Flush content before atomically publishing the digest. Do not acknowledge
        // completion until both the result entry and its parent directory are durable.
        await this.retain(partPath, verified.sizeBytes);
        await this.withAccounting(async () => {
          await rename(partPath, finalPath);
          await this.syncDirectory(results);
          await this.syncDirectory(opts.root);
        });
      } else {
        try {
          await link(partPath, finalPath).catch(async (e: NodeJS.ErrnoException) => {
            if (e.code === 'EEXIST') return;
            await rename(partPath, finalPath);
          });
        } finally {
          await rm(partPath, { force: true }).catch(() => undefined);
        }
        if (opts.retainOutput) await this.retain(finalPath, verified.sizeBytes);
      }
      return { sha256, sizeBytes: verified.sizeBytes, bytesReceived: writtenThisCall, complete: true, retained: opts.retainOutput, durable: opts.durable };
    } finally {
      ComputeArtifactStore.writers.delete(partPath);
    }
  }

  /** Stream a cached SHA-256 artifact out over an HTTP response without full-file RAM buffering. */
  async streamDownload(root: string, sha256: string, offset: number, res: ServerResponse, durable = false): Promise<void> {
    validateSha256(sha256);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid download offset');
    const target = await this.readPath(root, sha256, durable);
    const st = await lstat(target);
    if (!st.isFile() || st.nlink !== 1) throw new Error('Cached artifact not found');
    if (durable && (await computeFileSha256(target)).sha256 !== sha256) throw new Error('Result checksum mismatch');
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
      res.on('close', () => {
        rs.destroy();
        if (!res.writableFinished) reject(new Error('Artifact download interrupted'));
      });
      rs.pipe(res);
    });
  }

  /** Stream a file into content-addressed cache without buffering full contents in heap. */
  async cacheLocalFileStreaming(root: string, srcPath: string, expectedSha256: string, maxCacheBytes: number, durable = false): Promise<{ sizeBytes: number }> {
    validateSha256(expectedSha256);
    const src = await open(srcPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    const uploadId = `output-${randomUUID()}`;
    try {
      const st = await src.stat();
      if (!st.isFile() || st.nlink !== 1) throw new Error('Unsafe source file for artifact cache');
      const req = src.createReadStream({ autoClose: false });
      try {
        const result = await this.uploadStream({
          root, sha256: expectedSha256, uploadId, offset: 0, totalBytes: st.size,
          maxUploadBytes: maxCacheBytes, maxCacheBytes, req, retainOutput: true, durable,
        });
        if (!result.complete) throw new Error('Incomplete output cache write');
        return { sizeBytes: result.sizeBytes };
      } finally {
        req.destroy();
      }
    } catch (err) {
      await this.deletePartial(root, uploadId).catch(() => undefined);
      throw err;
    } finally {
      await src.close();
    }
  }

  private async evictCacheIfNeeded(cacheDir: string, maxCacheBytes: number): Promise<void> {
    const entries = await readdir(cacheDir);
    const items: Array<{ name: string; path: string; size: number; atimeMs: number }> = [];
    let total = 0;
    for (const name of entries) {
      if (!SHA256_HEX_RE.test(name)) continue;
      const p = join(cacheDir, name);
      const s = await lstat(p).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
        return null;
      });
      if (!s || !s.isFile()) continue;
      total += s.size;
      if ((s.mode & 0o200) === 0 && Date.now() - s.mtimeMs < 24 * 60 * 60_000) continue;
      items.push({ name, path: p, size: s.size, atimeMs: s.atimeMs || s.mtimeMs });
    }
    if (total <= maxCacheBytes) return;
    if (total - items.reduce((sum, item) => sum + item.size, 0) > maxCacheBytes) {
      throw new Error('Artifact cache capacity reserved for retained outputs');
    }
    items.sort((a, b) => a.atimeMs - b.atimeMs);
    for (const item of items) {
      if (total <= maxCacheBytes) break;
      await rm(item.path, { force: true });
      total -= item.size;
    }
  }
}
