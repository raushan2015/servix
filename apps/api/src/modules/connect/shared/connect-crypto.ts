// Author: RAUSHAN KUMAR CHAUDHARY
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as cryptoSign,
  timingSafeEqual,
  verify as cryptoVerify,
} from 'node:crypto';

const ENVELOPE_INFO = 'servix-connect-e2ee-v1';
const TRANSPORT_INFO = 'servix-connect-transport-v1';

/** Canonical SHA-256 fingerprint of an Ed25519 SPKI public key, formatted as colon-separated uppercase hex. */
export function fingerprintFromPublicKey(publicKeyB64: string): string {
  const der = Buffer.from(publicKeyB64, 'base64url');
  const hex = createHash('sha256').update(der).digest('hex').toUpperCase();
  return hex.match(/.{1,4}/g)?.join(':') ?? hex;
}

export function shortFingerprint(fingerprint: string): string {
  return fingerprint.replace(/:/g, '').slice(0, 16);
}

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function generateEd25519Identity() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const publicKeyB64 = Buffer.from(spki).toString('base64url');
  const privateKeyPem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  return {
    publicKeyB64,
    privateKeyPem,
    fingerprint: fingerprintFromPublicKey(publicKeyB64),
  };
}

export function generateX25519Keypair() {
  const { publicKey, privateKey } = generateKeyPairSync('x25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const kxPublicKeyB64 = Buffer.from(spki).toString('base64url');
  const kxPrivateKeyPem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  return { kxPublicKeyB64, kxPrivateKeyPem };
}

export function signEd25519(privateKeyPem: string, data: string | Buffer): string {
  const key = createPrivateKey(privateKeyPem);
  return cryptoSign(null, typeof data === 'string' ? Buffer.from(data, 'utf8') : data, key).toString('base64url');
}

export function verifyEd25519(publicKeyB64: string, data: string | Buffer, signatureB64: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKeyB64, 'base64url'), format: 'der', type: 'spki' });
    const sig = Buffer.from(signatureB64, 'base64url');
    return cryptoVerify(null, typeof data === 'string' ? Buffer.from(data, 'utf8') : data, key, sig);
  } catch {
    return false;
  }
}

function deriveEnvelopeKey(sharedSecret: Buffer, nonce: string): Buffer {
  return Buffer.from(hkdfSync('sha256', sharedSecret, Buffer.from(nonce, 'utf8'), ENVELOPE_INFO, 32));
}

/** Ephemeral X25519 ECDH + HKDF-SHA256 + AES-256-GCM authenticated encryption for pairing and credential bootstrap. */
export function sealEnvelope(opts: {
  recipientKxPublicKeyB64: string;
  nonce: string;
  aad: string;
  plaintext: string;
}): { ephemeralPublicKeyB64: string; encryptedPayload: string } {
  const eph = generateKeyPairSync('x25519');
  const recipientKey = createPublicKey({
    key: Buffer.from(opts.recipientKxPublicKeyB64, 'base64url'),
    format: 'der',
    type: 'spki',
  });
  const shared = diffieHellman({ privateKey: eph.privateKey, publicKey: recipientKey });
  const aesKey = deriveEnvelopeKey(shared, opts.nonce);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(Buffer.from(opts.aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(opts.plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const ephemeralPublicKeyB64 = Buffer.from(eph.publicKey.export({ format: 'der', type: 'spki' })).toString('base64url');
  const encryptedPayload = ['v1', iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join('.');
  return { ephemeralPublicKeyB64, encryptedPayload };
}

export function openEnvelope(opts: {
  recipientKxPrivateKeyPem: string;
  senderEphemeralPublicKeyB64: string;
  nonce: string;
  aad: string;
  encryptedPayload: string;
}): string {
  const [v, ivB64, tagB64, ctB64] = opts.encryptedPayload.split('.');
  if (v !== 'v1' || !ivB64 || !tagB64 || !ctB64) throw new Error('Invalid encrypted envelope format');
  const priv = createPrivateKey(opts.recipientKxPrivateKeyPem);
  const pub = createPublicKey({
    key: Buffer.from(opts.senderEphemeralPublicKeyB64, 'base64url'),
    format: 'der',
    type: 'spki',
  });
  const shared = diffieHellman({ privateKey: priv, publicKey: pub });
  const aesKey = deriveEnvelopeKey(shared, opts.nonce);
  const decipher = createDecipheriv('aes-256-gcm', aesKey, Buffer.from(ivB64, 'base64url'));
  decipher.setAAD(Buffer.from(opts.aad, 'utf8'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64url')), decipher.final()]).toString('utf8');
}

export function generatePeerSecret(): string {
  return randomBytes(32).toString('base64url');
}

export function canonicalPeerSignatureInput(opts: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  peerId: string;
  targetId: string;
  bodyHash: string;
}): string {
  return [
    opts.method.toUpperCase(),
    opts.path,
    opts.timestamp,
    opts.nonce,
    opts.peerId,
    opts.targetId,
    opts.bodyHash,
  ].join('\n');
}

export function computeRequestHmac(peerSecret: string, canonical: string): string {
  return createHmac('sha256', Buffer.from(peerSecret, 'base64url')).update(canonical).digest('base64url');
}

export function verifyRequestHmac(peerSecret: string, canonical: string, givenHmac: string): boolean {
  try {
    const expected = Buffer.from(computeRequestHmac(peerSecret, canonical), 'base64url');
    const actual = Buffer.from(givenHmac, 'base64url');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/** Encrypts/decrypts authenticated peer JSON frames using the shared peer secret + nonce (defense in depth over HTTP LAN). */
export function sealPeerMessage(peerSecret: string, nonce: string, aad: string, plaintext: string): string {
  const aesKey = Buffer.from(hkdfSync('sha256', Buffer.from(peerSecret, 'base64url'), Buffer.from(nonce, 'utf8'), TRANSPORT_INFO, 32));
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', aesKey, iv);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function openPeerMessage(peerSecret: string, nonce: string, aad: string, sealed: string): string {
  const [v, ivB64, tagB64, ctB64] = sealed.split('.');
  if (v !== 'v1' || !ivB64 || !tagB64 || !ctB64) throw new Error('Invalid peer transport frame');
  const aesKey = Buffer.from(hkdfSync('sha256', Buffer.from(peerSecret, 'base64url'), Buffer.from(nonce, 'utf8'), TRANSPORT_INFO, 32));
  const decipher = createDecipheriv('aes-256-gcm', aesKey, Buffer.from(ivB64, 'base64url'));
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64url')), decipher.final()]).toString('utf8');
}
