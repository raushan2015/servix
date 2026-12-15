// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComputeArtifactStore } from '../src/compute/isolation/artifact-store.js';
import { DockerImagePreparer, extractRegistryAndRepo } from '../src/compute/runtime/image-preparer.js';

import { dockerCommand } from '../src/compute/runtime/docker-inspect.js';

vi.mock('../src/compute/runtime/docker-inspect.js', () => ({ dockerCommand: vi.fn() }));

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

  it.each([
    { code: null, out: '', err: '[stopped: SIGTERM]' },
    { code: 1, out: '', err: 'Cannot connect to the Docker daemon' },
    { code: 0, out: 'truncated', err: '' },
  ])('reports unavailable inspection separately from policy denial ($err)', async (reply) => {
    const preparer = new DockerImagePreparer(root);
    vi.mocked(dockerCommand).mockResolvedValue(reply);
    await expect(preparer.ensureImage('alpine@sha256:' + 'a'.repeat(64), 'interrupted'))
      .rejects.toThrow(/IMAGE_INSPECTION_UNAVAILABLE/);
    expect(preparer.listStatuses()).toEqual([]);
  });

  it('denies automatic image downloads when allowImagePull is false or registry is not allowlisted', async () => {
    const preparer = new DockerImagePreparer(root);
    vi.mocked(dockerCommand).mockResolvedValue({ code: 1, out: '', err: 'Error: No such image: missing' });
    const fakeDigest = 'sha256:' + 'f'.repeat(64);
    await expect(preparer.ensureImage(`unloaded-nonexistent-repo/img@${fakeDigest}`, 'alloc-1'))
      .rejects.toThrow(/IMAGE_PULL_PROHIBITED/);

    preparer.updatePolicy({ allowImagePull: true, approvedRegistries: ['ghcr.io'], approvedImagePatterns: ['ghcr.io/servix/*'] });
    await expect(preparer.ensureImage(`docker.io/library/alpine@${fakeDigest}`, 'alloc-2'))
      .rejects.toThrow(/IMAGE_REGISTRY_DENIED/);

    await expect(preparer.ensureImage(`ghcr.io/untrusted/img@${fakeDigest}`, 'alloc-3'))
      .rejects.toThrow(/IMAGE_PATTERN_DENIED/);
  });

  it('bounds concurrent partial files and expires abandoned uploads', async () => {
    const store = new ComputeArtifactStore();
    const upload = (uploadId: string, size: number) => {
      const data = new PassThrough();
      data.end('1234');
      return store.uploadStream({
        root, sha256: sha256('123456'), uploadId, offset: 0, totalBytes: size,
        maxCacheBytes: 8, maxUploadBytes: 16, req: data as unknown as IncomingMessage,
      });
    };
    await expect(upload('oversize', 10)).rejects.toThrow();
    await upload('partial-1', 6);
    await expect(upload('partial-2', 6)).rejects.toThrow();
    await utimes(join(root, 'cache/partial/partial-1.part'), new Date(0), new Date(0));
    await upload('partial-2', 6);
    expect((await store.getStatus(root, sha256('123456'), 'partial-1')).partialBytes).toBe(0);
  });

  it('keeps durable origin results outside both caches and accounts for them after restart', async () => {
    const put = async (value: string, durable = false) => {
      const req = new PassThrough();
      req.end(value);
      return new ComputeArtifactStore().uploadStream({
        root, req, sha256: sha256(value), uploadId: 'new-result', totalBytes: value.length,
        offset: 0, maxCacheBytes: 8, maxUploadBytes: 8, retainOutput: durable, durable,
      });
    };
    await expect(put('abcde', true)).resolves.toMatchObject({ complete: true, durable: true });
    const path = join(root, 'results', sha256('abcde'));
    await utimes(path, new Date(0), new Date(0));
    await rm(join(root, 'cache'), { recursive: true });
    await put('abc');
    await expect(put('more')).rejects.toThrow(/capacity/);
    const store = new ComputeArtifactStore();
    expect((await store.getStatus(root, sha256('abcde'))).cached).toBe(false);
    expect((await store.getStatus(root, sha256('abcde'), undefined, true, true)).cached).toBe(true);
    await expect(put('abcde', true)).resolves.toMatchObject({ durable: true });
  });

  it('reserves retained results across restarts, deduplication and eviction pressure', async () => {
    const put = (body: string, retainOutput = false) => {
      const req = new PassThrough();
      req.end(body);
      return new ComputeArtifactStore().uploadStream({
        root, sha256: sha256(body), uploadId: 'upload-' + body, offset: 0, totalBytes: body.length,
        maxCacheBytes: 8, maxUploadBytes: 8, req, retainOutput,
      });
    };
    await put('aaa');
    await put('aaa', true);
    await put('bbb', true);
    await expect(put('ccc')).rejects.toThrow(/capacity/);
    expect((await new ComputeArtifactStore().getStatus(root, sha256('aaa'))).cached).toBe(true);
    await utimes(join(root, 'cache/sha256', sha256('aaa')), new Date(0), new Date(0));
    expect((await put('ccc')).complete).toBe(true);
    expect((await new ComputeArtifactStore().getStatus(root, sha256('bbb'))).cached).toBe(true);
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
