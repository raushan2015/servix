// Author: RAUSHAN KUMAR CHAUDHARY
import { PassThrough } from 'node:stream';
import { deriveStreamSessionKey, openStreamFrame, sealStreamFrame } from '../../src/modules/connect/streaming/stream-cipher.js';
import { createDecryptTransform, createEncryptTransform } from '../../src/modules/connect/streaming/stream-pipe.js';
import { describe, expect, it } from 'vitest';

describe('Servix Connect Phase 2 Encrypted Stream Cipher', () => {
  it('derives session keys and round-trips binary/text frames cleanly', () => {
    const k1 = deriveStreamSessionKey('peer-secret-value', 'sess-1', 'tok-1');
    const k2 = deriveStreamSessionKey('peer-secret-value', 'sess-1', 'tok-1');
    expect(k1.equals(k2)).toBe(true);

    const kOther = deriveStreamSessionKey('peer-secret-value', 'sess-2', 'tok-1');
    expect(k1.equals(kOther)).toBe(false);

    const textPkt = sealStreamFrame(k1, 1, 0, false, Buffer.from('{"t":"in","d":"ls\\n"}'));
    const openedText = openStreamFrame(k2, 1, 0, textPkt);
    expect(openedText.isBinary).toBe(false);
    expect(openedText.payload.toString('utf8')).toBe('{"t":"in","d":"ls\\n"}');

    const binPkt = sealStreamFrame(k1, 2, 1, true, Buffer.from([0x00, 0x1b, 0x5b, 0x4b]));
    const openedBin = openStreamFrame(k2, 2, 1, binPkt);
    expect(openedBin.isBinary).toBe(true);
    expect(openedBin.payload).toEqual(Buffer.from([0x00, 0x1b, 0x5b, 0x4b]));
  });

  it('rejects replayed, out-of-order, wrong-direction, or tampered packets', () => {
    const key = deriveStreamSessionKey('peer-secret-value', 'sess-9', 'tok-9');
    const pkt0 = sealStreamFrame(key, 1, 0, true, Buffer.from('ls'));
    const pkt1 = sealStreamFrame(key, 1, 1, true, Buffer.from('pwd'));

    // Wrong direction
    expect(() => openStreamFrame(key, 2, 0, pkt0)).toThrow();
    // Replayed / wrong sequence
    expect(() => openStreamFrame(key, 1, 1, pkt0)).toThrow();
    expect(() => openStreamFrame(key, 1, 0, pkt1)).toThrow();
    // Tampered ciphertext byte
    const tampered = Buffer.from(pkt0);
    tampered[tampered.length - 1] ^= 0xff;
    expect(() => openStreamFrame(key, 1, 0, tampered)).toThrow();
  });

  it('streams multi-chunk transfers cleanly through encrypt and decrypt transforms', async () => {
    const key = deriveStreamSessionKey('peer-secret-stream', 'stream-id', 'nonce-1');
    const enc = createEncryptTransform(key, 2);
    const dec = createDecryptTransform(key, 2);
    const src = new PassThrough();
    const out: Buffer[] = [];

    src.pipe(enc).pipe(dec);
    dec.on('data', (c: Buffer) => out.push(c));

    // > 140 KB across irregular writes to test 64KB chunking & TCP boundary splitting
    const payload = Buffer.alloc(140 * 1024);
    for (let i = 0; i < payload.length; i++) payload[i] = i & 0xff;

    src.write(payload.subarray(0, 7777));
    src.write(payload.subarray(7777, 90123));
    src.end(payload.subarray(90123));

    await new Promise<void>((resolve, reject) => {
      dec.on('end', resolve);
      dec.on('error', reject);
      enc.on('error', reject);
    });

    expect(Buffer.concat(out).equals(payload)).toBe(true);
  });
});
