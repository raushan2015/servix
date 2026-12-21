// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/env.js';
import { download, kindOf, mimeOf } from '../src/files/ops.js';

describe('inline media downloads', () => {
  const previous = { hostRw: env.hostRw, fileRoots: env.fileRoots };
  const server = createServer((req, res) => {
    void download('/media/clip.MP4', res, true, req.headers.range);
  });
  let url: string;
  let root: string;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'servix-media-'));
    Object.assign(env, { hostRw: root, fileRoots: ['/media'] });
    await mkdir(join(root, 'media'));
    await writeFile(join(root, 'media/clip.MP4'), 'abcdefghij');
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No test port');
    url = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    server.close();
    Object.assign(env, previous);
    await rm(root, { recursive: true, force: true });
  });

  it('reports media types and serves the complete file by default', async () => {
    expect(kindOf('clip.MP4', false)).toBe('MP4 Video');
    expect(mimeOf('photo.avif')).toBe('image/avif');
    expect(mimeOf('clip.webm')).toBe('video/webm');
    const response = await fetch(url);
    expect(response.status).toBe(200);
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(response.headers.get('content-type')).toBe('video/mp4');
    expect(await response.text()).toBe('abcdefghij');
  });

  it.each([
    ['bytes=0-1', 206, 'bytes 0-1/10', 'ab'],
    ['bytes=6-', 206, 'bytes 6-9/10', 'ghij'],
    ['bytes=-3', 206, 'bytes 7-9/10', 'hij'],
    ['bytes=8-20', 206, 'bytes 8-9/10', 'ij'],
    ['bytes=10-', 416, 'bytes */10', ''],
  ])('supports playback requests for %s', async (range, status, contentRange, body) => {
    const response = await fetch(url, { headers: { range } });
    expect(response.status).toBe(status);
    expect(response.headers.get('content-range')).toBe(contentRange);
    expect(response.headers.get('content-length')).toBe(String(body.length));
    expect(await response.text()).toBe(body);
  });
});
