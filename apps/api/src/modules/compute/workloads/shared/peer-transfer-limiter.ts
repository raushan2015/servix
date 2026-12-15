// Author: RAUSHAN KUMAR CHAUDHARY
import { Transform } from 'node:stream';
import type { Redis } from 'ioredis';

// Use one clock for all API processes. Reserve wire time in microseconds and
// expire the key as soon as the last scheduled chunk has been transmitted.
const reserve = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000000 + tonumber(t[2])
local tail = tonumber(redis.call('GET', KEYS[1]) or '0')
local finish = math.max(now, tail) + tonumber(ARGV[1])
local wait = math.ceil((finish - now) / 1000)
if wait > 60000 then return -1 end
redis.call('PSETEX', KEYS[1], wait, string.format('%.0f', finish))
return wait
`;

export function peerTransferLimiter(redis: Redis, orgId: string, bytesPerSec?: number | null) {
  let timer: NodeJS.Timeout | undefined;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      if (bytesPerSec == null || chunk.length === 0) return done(null, chunk);
      if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return done(new Error('Invalid peer transfer limit'));
      const micros = Math.ceil((chunk.length * 1_000_000) / bytesPerSec);
      void redis.eval(reserve, 1, 'compute:transfer:' + orgId, micros).then(delay => {
        if (this.destroyed) return;
        if (typeof delay !== 'number' || delay < 0) return done(new Error('Peer transfer queue is full'));
        timer = setTimeout(() => done(null, chunk), delay);
      }, done);
    },
    destroy(error, done) {
      clearTimeout(timer);
      done(error);
    },
  });
}
