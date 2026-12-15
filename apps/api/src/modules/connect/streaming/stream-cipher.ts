// Author: RAUSHAN KUMAR CHAUDHARY
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

const STREAM_INFO = 'servix-connect-stream-v2';
const HEADER_LEN = 7; // [version:1][dir:1][flags:1][seq:4]
const IV_LEN = 12;
const TAG_LEN = 16;

export type StreamDirection = 1 | 2; // 1 = origin -> destination, 2 = destination -> origin

/**
 * Derives a unique 256-bit AEAD session key bound to the shared peer credential,
 * session UUID, and single-use stream token.
 */
export function deriveStreamSessionKey(peerSecret: string, sessionId: string, streamToken: string): Buffer {
  return Buffer.from(
    hkdfSync('sha256', Buffer.from(peerSecret, 'utf8'), Buffer.from(`${sessionId}:${streamToken}`, 'utf8'), STREAM_INFO, 32),
  );
}

/**
 * Encrypts a single binary or text frame using AES-256-GCM bound to direction & monotonic sequence number.
 * Packet wire format: [version(1)=1][dir(1)][flags(1): bit0=binary][seq(4 BE)][iv(12)][tag(16)][ciphertext...]
 */
export function sealStreamFrame(
  key: Buffer,
  dir: StreamDirection,
  seq: number,
  isBinary: boolean,
  payload: Buffer,
): Buffer {
  const header = Buffer.allocUnsafe(HEADER_LEN);
  header.writeUInt8(1, 0);
  header.writeUInt8(dir, 1);
  header.writeUInt8(isBinary ? 1 : 0, 2);
  header.writeUInt32BE(seq >>> 0, 3);

  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  const ct = Buffer.concat([cipher.update(payload), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([header, iv, tag, ct]);
}

/**
 * Decrypts and authenticates an encrypted stream frame, enforcing exact direction and monotonic sequence ordering.
 */
export function openStreamFrame(
  key: Buffer,
  expectedDir: StreamDirection,
  expectedSeq: number,
  packet: Buffer,
): { isBinary: boolean; seq: number; payload: Buffer } {
  if (packet.length < HEADER_LEN + IV_LEN + TAG_LEN) {
    throw new Error('Malformed encrypted stream frame');
  }
  const version = packet.readUInt8(0);
  const dir = packet.readUInt8(1);
  const flags = packet.readUInt8(2);
  const seq = packet.readUInt32BE(3);
  if (version !== 1 || dir !== expectedDir || seq !== (expectedSeq >>> 0)) {
    throw new Error('Stream frame authentication or sequence check failed');
  }
  const header = packet.subarray(0, HEADER_LEN);
  const iv = packet.subarray(HEADER_LEN, HEADER_LEN + IV_LEN);
  const tag = packet.subarray(HEADER_LEN + IV_LEN, HEADER_LEN + IV_LEN + TAG_LEN);
  const ct = packet.subarray(HEADER_LEN + IV_LEN + TAG_LEN);

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(header);
  decipher.setAuthTag(tag);
  const payload = Buffer.concat([decipher.update(ct), decipher.final()]);
  return { isBinary: (flags & 1) === 1, seq, payload };
}

/**
 * Length-prefixed streaming chunk framing over HTTP transfer pipes (`[len:uint32BE][sealedFrame...]`)
 * so large file downloads/uploads encrypt 64KB chunks on-the-fly without buffering whole files.
 */
export function frameEncryptedChunk(
  key: Buffer,
  dir: StreamDirection,
  seq: number,
  chunk: Buffer,
): Buffer {
  const sealed = sealStreamFrame(key, dir, seq, true, chunk);
  const prefix = Buffer.allocUnsafe(4);
  prefix.writeUInt32BE(sealed.length, 0);
  return Buffer.concat([prefix, sealed]);
}
