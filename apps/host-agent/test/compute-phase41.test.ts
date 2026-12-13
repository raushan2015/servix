import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ComputeArtifactStore } from '../src/compute/isolation/artifact-store.js';
import { DockerImagePreparer, extractRegistryAndRepo } from '../src/compute/runtime/image-preparer.js';

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

describe('Servix Compute Phase 4.1 — Host Agent Artifact Store & Image Preparation', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'servix-p41-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('extracts Docker registry hostnames accurately', () => {
    expect(extractRegistryAndRepo('alpine')).toEqual({ registry: 'docker.io', repoPath: 'alpine' });
    expect(extractRegistryAndRepo('library/alpine')).toEqual({ registry: 'docker.io', repoPath: 'library/alpine' });
    expect(extractRegistryAndRepo('ghcr.io/servix/worker')).toEqual({ registry: 'ghcr.io', repoPath: 'servix/worker' });
    expect(extractRegistryAndRepo('localhost:5000/test-img')).toEqual({ registry: 'localhost:5000', repoPath: 'test-img' });
  });

  it('denies automatic image downloads when allowImagePull is false or registry is not allowlisted', async () => {
    const preparer = new DockerImagePreparer(root);
    const fakeDigest = 'sha256:' + 'f'.repeat(64);
    await expect(preparer.ensureImage(`unloaded-nonexistent-repo/img@${fakeDigest}`, 'alloc-1'))
      .rejects.toThrow(/IMAGE_PULL_PROHIBITED/);

    preparer.updatePolicy({ allowImagePull: true, approvedRegistries: ['ghcr.io'], approvedImagePatterns: ['ghcr.io/servix/*'] });
    await expect(preparer.ensureImage(`docker.io/library/alpine@${fakeDigest}`, 'alloc-2'))
      .rejects.toThrow(/IMAGE_REGISTRY_DENIED/);

    await expect(preparer.ensureImage(`ghcr.io/untrusted/img@${fakeDigest}`, 'alloc-3'))
      .rejects.toThrow(/IMAGE_PATTERN_DENIED/);
  });

  it('supports resumable chunked artifact upload, SHA-256 verification, corruption rejection, and offset streaming download', async () => {
    const store = new ComputeArtifactStore();
    const payload = Buffer.alloc(128 * 1024, 0x5a);
    payload.write('PHASE41-HEADER', 0, 'utf8');
    payload.write('PHASE41-FOOTER', payload.length - 14, 'utf8');
    const digest = sha256(payload);
    const uploadId = 'upload-test-01';

    // 1. First chunk (half of payload)
    const part1 = new PassThrough();
    part1.end(payload.subarray(0, 65536));
    const r1 = await store.uploadStream({
      root,
      sha256: digest,
      uploadId,
      offset: 0,
      totalBytes: payload.length,
      maxCacheBytes: 4 * 1024 ** 2,
      maxUploadBytes: 4 * 1024 ** 2,
      req: part1 as unknown as IncomingMessage,
    });
    expect(r1.complete).toBe(false);

    // Query partial offset status
    const st1 = await store.getStatus(root, digest, uploadId);
    expect(st1).toEqual({ cached: false, sizeBytes: 0, partialBytes: 65536 });

    // 2. Resume second chunk from exact partial offset
    const part2 = new PassThrough();
    part2.end(payload.subarray(65536));
    const r2 = await store.uploadStream({
      root,
      sha256: digest,
      uploadId,
      offset: st1.partialBytes,
      totalBytes: payload.length,
      maxCacheBytes: 4 * 1024 ** 2,
      maxUploadBytes: 4 * 1024 ** 2,
      req: part2 as unknown as IncomingMessage,
    });
    expect(r2.complete).toBe(true);
    expect(r2.sizeBytes).toBe(payload.length);

    // 3. Stream download with offset
    const chunks: Buffer[] = [];
    const fakeRes = new PassThrough() as unknown as ServerResponse & { headers: Record<string, string>; statusCode: number };
    fakeRes.headers = {};
    (fakeRes as any).writeHead = (code: number, hdrs: Record<string, string>) => {
      fakeRes.statusCode = code;
      fakeRes.headers = hdrs;
    };
    fakeRes.on('data', (c: Buffer) => chunks.push(c));
    await store.streamDownload(root, digest, 100_000, fakeRes);
    expect(Buffer.concat(chunks)).toEqual(payload.subarray(100_000));

    // 4. Reject mismatched digest upload
    const badStream = new PassThrough();
    badStream.end(Buffer.from('corrupt-bytes'));
    await expect(store.uploadStream({
      root,
      sha256: sha256('expected-different'),
      uploadId: 'upload-bad-01',
      offset: 0,
      totalBytes: 13,
      maxCacheBytes: 4 * 1024 ** 2,
      maxUploadBytes: 4 * 1024 ** 2,
      req: badStream as unknown as IncomingMessage,
    })).rejects.toThrow(/SHA-256 verification failed/);
  });
});
