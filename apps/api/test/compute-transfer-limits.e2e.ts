// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Redis } from 'ioredis';
import { expect, it } from 'vitest';
import { peerTransferLimiter } from '../src/modules/compute/workloads/shared/peer-transfer-limiter.js';

it('shares one transfer budget across independent API connections and both directions', async () => {
  const url = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6391/15';
  const clients = [new Redis(url), new Redis(url)];
  const org = randomUUID();
  try {
    await Promise.all(clients.map(client => client.ping()));
    const start = performance.now();
    const counts = await Promise.all(clients.map(async client => {
      let bytes = 0;
      await pipeline(
        Readable.from([Buffer.alloc(256 * 1024)]),
        peerTransferLimiter(client, org, 1024 ** 2),
        new Writable({ write(chunk, _, done) { bytes += chunk.length; done(); } }),
      );
      return bytes;
    }));
    expect(counts).toEqual([262144, 262144]);
    expect(performance.now() - start).toBeGreaterThanOrEqual(490);
  } finally {
    clients.forEach(client => client.disconnect());
  }
});
