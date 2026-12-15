// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import {
  canonicalPeerSignatureInput,
  computeRequestHmac,
  fingerprintFromPublicKey,
  generateEd25519Identity,
  generatePeerSecret,
  generateX25519Keypair,
  openEnvelope,
  openPeerMessage,
  sealEnvelope,
  sealPeerMessage,
  sha256Hex,
  shortFingerprint,
  signEd25519,
  verifyEd25519,
  verifyRequestHmac,
} from '../../src/modules/connect/shared/connect-crypto.js';

describe('Servix Connect Cryptography', () => {
  it('generates Ed25519 identities with deterministic SHA-256 fingerprints and verifiable signatures', () => {
    const id = generateEd25519Identity();
    expect(id.fingerprint).toBe(fingerprintFromPublicKey(id.publicKeyB64));
    expect(shortFingerprint(id.fingerprint)).toHaveLength(16);

    const payload = 'servix-challenge:nonce-123:2026-12-10T00:00:00Z';
    const sig = signEd25519(id.privateKeyPem, payload);
    expect(verifyEd25519(id.publicKeyB64, payload, sig)).toBe(true);
    expect(verifyEd25519(id.publicKeyB64, `${payload}:tampered`, sig)).toBe(false);

    const other = generateEd25519Identity();
    expect(verifyEd25519(other.publicKeyB64, payload, sig)).toBe(false);
  });

  it('seals and opens X25519 + HKDF-SHA256 + AES-256-GCM envelopes and rejects AAD tampering', () => {
    const kx = generateX25519Keypair();
    const secret = JSON.stringify({ email: 'admin@example.com', password: 'correct-horse-battery' });
    const { ephemeralPublicKeyB64, encryptedPayload } = sealEnvelope({
      recipientKxPublicKeyB64: kx.kxPublicKeyB64,
      nonce: 'nonce-abc',
      aad: 'peer-1:peer-2:nonce-abc',
      plaintext: secret,
    });

    expect(encryptedPayload.startsWith('v1.')).toBe(true);
    expect(encryptedPayload).not.toContain('correct-horse-battery');

    const opened = openEnvelope({
      recipientKxPrivateKeyPem: kx.kxPrivateKeyPem,
      senderEphemeralPublicKeyB64: ephemeralPublicKeyB64,
      nonce: 'nonce-abc',
      aad: 'peer-1:peer-2:nonce-abc',
      encryptedPayload,
    });
    expect(opened).toBe(secret);

    expect(() =>
      openEnvelope({
        recipientKxPrivateKeyPem: kx.kxPrivateKeyPem,
        senderEphemeralPublicKeyB64: ephemeralPublicKeyB64,
        nonce: 'nonce-abc',
        aad: 'wrong-aad',
        encryptedPayload,
      }),
    ).toThrow();
  });

  it('computes timing-safe HMAC request signatures and encrypts peer transport frames', () => {
    const secret = generatePeerSecret();
    const canonical = canonicalPeerSignatureInput({
      method: 'POST',
      path: '/api/v1/connect/peer/capability',
      timestamp: '2026-12-10T10:00:00.000Z',
      nonce: 'n-123456',
      peerId: 'inst-a',
      targetId: 'inst-b',
      bodyHash: sha256Hex('{"capability":"server.overview"}'),
    });
    const hmac = computeRequestHmac(secret, canonical);
    expect(verifyRequestHmac(secret, canonical, hmac)).toBe(true);
    expect(verifyRequestHmac(secret, `${canonical}x`, hmac)).toBe(false);

    const frame = sealPeerMessage(secret, 'n-123456', 'inst-a:inst-b', '{"ok":true}');
    expect(frame).not.toContain('"ok":true');
    expect(openPeerMessage(secret, 'n-123456', 'inst-a:inst-b', frame)).toBe('{"ok":true}');
    expect(() => openPeerMessage(secret, 'n-123456', 'inst-a:inst-c', frame)).toThrow();
  });
});
