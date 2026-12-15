// Author: RAUSHAN KUMAR CHAUDHARY
import { Transform, type TransformCallback } from 'node:stream';
import { openStreamFrame, sealStreamFrame, type StreamDirection } from './stream-cipher.js';

const CHUNK_SIZE = 64 * 1024;
const MAX_ENCRYPTED_FRAME = CHUNK_SIZE + 128;

/**
 * Splits an arbitrary Readable stream into <= 64 KB chunks and encrypts each chunk
 * with AES-256-GCM bound to direction & strictly monotonic sequence number.
 */
export function createEncryptTransform(key: Buffer, dir: StreamDirection): Transform {
  let seq = 0;
  return new Transform({
    transform(chunk: Buffer | string, _encoding: BufferEncoding, cb: TransformCallback) {
      try {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        for (let offset = 0; offset < buf.length; offset += CHUNK_SIZE) {
          const slice = buf.subarray(offset, offset + CHUNK_SIZE);
          const sealed = sealStreamFrame(key, dir, seq++, true, slice);
          const prefix = Buffer.allocUnsafe(4);
          prefix.writeUInt32BE(sealed.length, 0);
          this.push(prefix);
          this.push(sealed);
        }
        cb();
      } catch (err) {
        cb(err instanceof Error ? err : new Error('Stream encryption failed'));
      }
    },
  });
}

/**
 * Reassembles `[uint32BE len][sealedFrame]` records across arbitrary TCP chunks
 * and authenticates/decrypts each frame strictly in sequence order.
 */
export function createDecryptTransform(key: Buffer, expectedDir: StreamDirection): Transform {
  let seq = 0;
  let pending: Buffer = Buffer.alloc(0);

  return new Transform({
    transform(chunk: Buffer | string, _encoding: BufferEncoding, cb: TransformCallback) {
      try {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        pending = pending.length === 0 ? buf : Buffer.concat([pending, buf]);

        while (pending.length >= 4) {
          const frameLen = pending.readUInt32BE(0);
          if (frameLen === 0 || frameLen > MAX_ENCRYPTED_FRAME) {
            cb(new Error('Encrypted stream frame length out of bounds'));
            return;
          }
          if (pending.length < 4 + frameLen) break;
          const packet = pending.subarray(4, 4 + frameLen);
          pending = pending.subarray(4 + frameLen);
          const { payload } = openStreamFrame(key, expectedDir, seq++, packet);
          this.push(payload);
        }
        cb();
      } catch (err) {
        cb(err instanceof Error ? err : new Error('Stream decryption failed'));
      }
    },
    flush(cb: TransformCallback) {
      if (pending.length > 0) {
        cb(new Error('Truncated encrypted stream frame at EOF'));
        return;
      }
      cb();
    },
  });
}
