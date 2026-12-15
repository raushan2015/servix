// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import type { ConnectChallengeResponse, ConnectPeerInfo } from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { SecretBox } from '../../../core/secrets/secret-box.js';
import {
  canonicalPeerSignatureInput,
  computeRequestHmac,
  fingerprintFromPublicKey,
  openPeerMessage,
  sealPeerMessage,
  sha256Hex,
  signEd25519,
  verifyEd25519,
} from './connect-crypto.js';
import { ConnectIdentityService } from './connect-identity.service.js';
import { parsePeerTargetUrl, resolveSafePeerTarget } from './peer-network-guard.js';

const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

export interface RawHttpResponse<T = unknown> {
  status: number;
  body: T;
  latencyMs: number;
}

@Injectable()
export class PeerClientService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly secrets: SecretBox,
    private readonly identityService: ConnectIdentityService,
  ) {}

  async requestJson<T = unknown>(opts: {
    baseUrl: string;
    method: 'GET' | 'POST';
    path: string;
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  }): Promise<RawHttpResponse<T>> {
    const parsed = parsePeerTargetUrl(opts.baseUrl);
    const { url, pinnedIp, family } = await resolveSafePeerTarget(parsed, {
      blockedLoopbackPort: this.env.NODE_ENV === 'test' ? undefined : this.env.API_PORT,
    });

    const targetPath = opts.path.startsWith('/') ? opts.path : `/${opts.path}`;
    const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
    const payload = opts.body === undefined ? undefined : Buffer.from(JSON.stringify(opts.body), 'utf8');
    const timeoutMs = opts.timeoutMs ?? 10_000;
    const started = Date.now();

    return new Promise<RawHttpResponse<T>>((resolve, reject) => {
      const headers: Record<string, string | number> = {
        host: url.host,
        accept: 'application/json',
        ...(payload ? { 'content-type': 'application/json', 'content-length': payload.length } : {}),
        ...(opts.headers ?? {}),
      };

      const onRes = (res: http.IncomingMessage) => {
        res.once('error', reject);
        res.once('aborted', () => reject(problem(502, 'PEER_RESPONSE_ABORTED', 'Peer response aborted')));
        res.once('close', () => {
          if (!res.complete) reject(problem(502, 'PEER_RESPONSE_INCOMPLETE', 'Incomplete peer response'));
        });
        const status = res.statusCode ?? 500;
        if (status >= 300 && status < 400) {
          res.resume();
          reject(problem(502, 'PEER_REDIRECT_BLOCKED', 'Peer server returned an unexpected redirect'));
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            req.destroy();
            reject(problem(502, 'PEER_RESPONSE_TOO_LARGE', 'Peer server response exceeded size limit'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let parsedBody: unknown;
          try {
            parsedBody = text ? JSON.parse(text) : undefined;
          } catch {
            parsedBody = text;
          }
          resolve({ status, body: parsedBody as T, latencyMs: Date.now() - started });
        });
      };

      const req =
        url.protocol === 'https:'
          ? https.request(
              {
                host: pinnedIp,
                port,
                family,
                method: opts.method,
                path: targetPath,
                servername: url.hostname,
                rejectUnauthorized: true,
                timeout: timeoutMs,
                headers,
              },
              onRes,
            )
          : http.request(
              {
                host: pinnedIp,
                port,
                family,
                method: opts.method,
                path: targetPath,
                timeout: timeoutMs,
                headers,
              },
              onRes,
            );

      req.on('timeout', () => {
        req.destroy();
        reject(problem(504, 'PEER_TIMEOUT', 'Connection to remote Servix server timed out'));
      });
      req.on('error', (err) => {
        reject(problem(502, 'PEER_UNREACHABLE', `Cannot reach remote Servix server (${err.message})`));
      });
      if (payload) req.write(payload);
      req.end();
    });
  }

  /** Probes a peer, verifies it is a Servix instance, and performs cryptographic Ed25519 challenge-response proof. */
  async probeAndVerifyPeer(rawAddress: string, explicitPort?: number): Promise<{
    address: string;
    peer: ConnectPeerInfo;
    latencyMs: number;
  }> {
    const defaultPort = explicitPort ?? this.identityService.panelPort();
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawAddress.trim());
    const primaryUrl = parsePeerTargetUrl(rawAddress, explicitPort ?? (hasScheme ? undefined : defaultPort), 'http');
    const candidates = hasScheme ? [primaryUrl.toString().replace(/\/+$/, '')] : [
      primaryUrl.toString().replace(/\/+$/, ''),
      ...(primaryUrl.protocol === 'http:' ? [] : []),
    ];

    let baseUrl = candidates[0]!;
    let infoRes: RawHttpResponse<ConnectPeerInfo>;
    try {
      infoRes = await this.requestJson<ConnectPeerInfo>({
        baseUrl,
        method: 'GET',
        path: '/api/v1/connect/peer/info',
        timeoutMs: 8_000,
      });
    } catch (err) {
      if (!hasScheme && !explicitPort) {
        const httpsAlt = parsePeerTargetUrl(rawAddress, undefined, 'https').toString().replace(/\/+$/, '');
        baseUrl = httpsAlt;
        infoRes = await this.requestJson<ConnectPeerInfo>({
          baseUrl,
          method: 'GET',
          path: '/api/v1/connect/peer/info',
          timeoutMs: 8_000,
        });
      } else {
        throw err;
      }
    }

    if (infoRes.status !== 200 || !infoRes.body || infoRes.body.product !== 'servix' || !infoRes.body.installationId || !infoRes.body.publicKey) {
      throw problem(502, 'NOT_SERVIX_PEER', 'Target address is not running a compatible Servix Connect server');
    }

    const info = infoRes.body;
    const expectedFp = fingerprintFromPublicKey(info.publicKey);
    if (expectedFp !== info.fingerprint) {
      throw problem(502, 'PEER_IDENTITY_INVALID', 'Remote server identity fingerprint does not match its public key');
    }

    const nonce = randomBytes(24).toString('base64url');
    const timestamp = new Date().toISOString();
    const chalRes = await this.requestJson<ConnectChallengeResponse>({
      baseUrl,
      method: 'POST',
      path: '/api/v1/connect/peer/challenge',
      body: { nonce, timestamp },
      timeoutMs: 8_000,
    });
    if (chalRes.status !== 200 && chalRes.status !== 201) {
      throw problem(502, 'PEER_CHALLENGE_FAILED', 'Remote server failed identity challenge');
    }
    const chal = chalRes.body;
    const challengeMsg = `servix-challenge-v1:${chal.nonce}:${chal.installationId}:${chal.kxPublicKey}:${chal.timestamp}`;
    if (
      chal.nonce !== nonce ||
      chal.installationId !== info.installationId ||
      chal.kxPublicKey !== info.kxPublicKey ||
      !verifyEd25519(info.publicKey, challengeMsg, chal.signature)
    ) {
      throw problem(502, 'PEER_IDENTITY_INVALID', 'Remote server failed cryptographic proof of identity');
    }

    return {
      address: baseUrl,
      peer: info,
      latencyMs: chalRes.latencyMs,
    };
  }

  /** Sends a mutually authenticated (Ed25519 + HMAC-SHA256) and encrypted transport request to a trusted peer. */
  async callTrustedPeer<T = unknown>(opts: {
    identity: ConnectIdentity;
    peer: ConnectPeer;
    method: 'GET' | 'POST';
    path: string;
    body?: unknown;
    timeoutMs?: number;
  }): Promise<{ data: T; latencyMs: number }> {
    if (opts.peer.trustStatus !== 'trusted' || !opts.peer.peerSecretSealed) {
      throw problem(403, 'PEER_REVOKED', 'Cannot communicate with a revoked peer');
    }

    const secretsToTry: Array<{ sealed: string; isPending: boolean }> = [
      { sealed: opts.peer.peerSecretSealed, isPending: false },
    ];
    if (opts.peer.pendingSecretSealed) {
      secretsToTry.push({ sealed: opts.peer.pendingSecretSealed, isPending: true });
    }
    if (
      opts.peer.previousSecretSealed &&
      opts.peer.previousSecretExpiresAt &&
      opts.peer.previousSecretExpiresAt > new Date()
    ) {
      secretsToTry.push({ sealed: opts.peer.previousSecretSealed, isPending: false });
    }

    const privateKey = this.identityService.unsealPrivateKey(opts.identity);
    const addresses = [
      opts.peer.primaryAddress,
      ...(Array.isArray(opts.peer.knownAddresses) ? opts.peer.knownAddresses.filter((a): a is string => typeof a === 'string') : []),
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    let lastErr: unknown;
    for (let sIdx = 0; sIdx < secretsToTry.length; sIdx++) {
      const candidate = secretsToTry[sIdx]!;
      const peerSecret = this.secrets.open(candidate.sealed);
      const timestamp = new Date().toISOString();
      const nonce = randomBytes(16).toString('base64url');
      const cleanPath = opts.path.split('?')[0]!;

      const wireBody =
        opts.method === 'GET'
          ? undefined
          : {
              sealed: sealPeerMessage(
                peerSecret,
                nonce,
                `${opts.identity.installationId}:${opts.peer.peerInstallationId}:${timestamp}:${cleanPath}`,
                JSON.stringify(opts.body ?? {}),
              ),
            };
      const rawBody = wireBody === undefined ? '' : JSON.stringify(wireBody);
      const canonical = canonicalPeerSignatureInput({
        method: opts.method,
        path: cleanPath,
        timestamp,
        nonce,
        peerId: opts.identity.installationId,
        targetId: opts.peer.peerInstallationId,
        bodyHash: sha256Hex(rawBody),
      });

      const signature = signEd25519(privateKey, canonical);
      const hmac = computeRequestHmac(peerSecret, canonical);
      const keyVersion = candidate.isPending
        ? (opts.peer.pendingCredentialVersion ?? opts.peer.credentialVersion + 1)
        : opts.peer.credentialVersion;

      let credentialRejected = false;
      for (const baseUrl of addresses) {
        try {
          const res = await this.requestJson<{ sealed?: string; code?: string; detail?: string; message?: string }>({
            baseUrl,
            method: opts.method,
            path: opts.path,
            body: wireBody,
            timeoutMs: opts.timeoutMs ?? 12_000,
            headers: {
              'x-servix-peer-id': opts.identity.installationId,
              'x-servix-target-id': opts.peer.peerInstallationId,
              'x-servix-timestamp': timestamp,
              'x-servix-nonce': nonce,
              'x-servix-signature': signature,
              'x-servix-hmac': hmac,
              'x-servix-key-version': String(keyVersion),
            },
          });
          if (res.status >= 400) {
            throw problem(
              res.status,
              res.body?.code ?? 'PEER_REMOTE_ERROR',
              res.body?.detail ?? res.body?.message ?? `Remote server returned ${res.status}`,
            );
          }

          if (res.status < 200 || res.status >= 300 || typeof res.body?.sealed !== 'string') {
            throw problem(502, 'PEER_RESPONSE_INVALID', 'Missing authenticated peer response');
          }
          const decrypted = openPeerMessage(
            peerSecret,
            nonce,
            `res:${opts.identity.installationId}:${opts.peer.peerInstallationId}:${timestamp}:${cleanPath}`,
            res.body.sealed,
          );
          const data: unknown = JSON.parse(decrypted);
          if (!data || typeof data !== 'object') {
            throw problem(502, 'PEER_RESPONSE_INVALID', 'Invalid peer response payload');
          }

          if (candidate.isPending) {
            // Remote accepted our staged rotation secret; promote it locally now.
            await this.prisma.connectPeer.update({
              where: { id: opts.peer.id, pendingSecretSealed: candidate.sealed, trustStatus: 'trusted' },
              data: {
                previousSecretSealed: opts.peer.peerSecretSealed,
                previousSecretExpiresAt: new Date(Date.now() + 120_000),
                peerSecretSealed: candidate.sealed,
                credentialVersion: keyVersion,
                pendingSecretSealed: null,
                pendingCredentialVersion: null,
              },
            }).catch(() => undefined);
          }

          return { data: data as T, latencyMs: res.latencyMs };
        } catch (err) {
          lastErr = err;
          if (err instanceof HttpException && err.getStatus() === 401 &&
              (err.getResponse() as { code?: string }).code === 'PEER_CREDENTIAL_INVALID') {
            credentialRejected = true;
            break;
          }
          // Do not retry other addresses on explicit auth/permission/revocation errors.
          if (err && typeof err === 'object' && 'status' in err) {
            const st = (err as { status: number }).status;
            if (st === 401 || st === 403 || st === 400 || st === 404) throw err;
          }
        }
      }
      if (!credentialRejected) break;
    }

    throw lastErr ?? problem(502, 'PEER_UNREACHABLE', 'Remote Servix server is not reachable');
  }

  /**
   * Builds signed peer headers + SSRF-safe resolved IP candidate list for WebSocket and raw HTTP streaming channels.
   */
  async prepareSignedPeerStreamRequest(opts: {
    identity: ConnectIdentity;
    peer: ConnectPeer;
    method: 'GET' | 'POST' | 'PUT';
    path: string;
    bodyHash?: string;
  }): Promise<{
    peerSecret: string;
    headers: Record<string, string>;
    targets: Array<{ url: URL; pinnedIp: string; family: number; port: number }>;
  }> {
    if (opts.peer.trustStatus !== 'trusted' || !opts.peer.peerSecretSealed) {
      throw problem(403, 'PEER_REVOKED', 'Cannot stream with a revoked peer');
    }
    const peerSecret = this.secrets.open(opts.peer.peerSecretSealed);
    const privateKey = this.identityService.unsealPrivateKey(opts.identity);
    const timestamp = new Date().toISOString();
    const nonce = randomBytes(16).toString('base64url');
    const cleanPath = opts.path.split('?')[0]!;
    const canonical = canonicalPeerSignatureInput({
      method: opts.method,
      path: cleanPath,
      timestamp,
      nonce,
      peerId: opts.identity.installationId,
      targetId: opts.peer.peerInstallationId,
      bodyHash: opts.bodyHash ?? sha256Hex(''),
    });
    const signature = signEd25519(privateKey, canonical);
    const hmac = computeRequestHmac(peerSecret, canonical);

    const addresses = [
      opts.peer.primaryAddress,
      ...(Array.isArray(opts.peer.knownAddresses)
        ? opts.peer.knownAddresses.filter((a): a is string => typeof a === 'string')
        : []),
    ].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

    const targets: Array<{ url: URL; pinnedIp: string; family: number; port: number }> = [];
    for (const baseUrl of addresses) {
      try {
        const parsed = parsePeerTargetUrl(baseUrl);
        const resolved = await resolveSafePeerTarget(parsed, {
          blockedLoopbackPort: this.env.NODE_ENV === 'test' ? undefined : this.env.API_PORT,
        });
        const port = Number(resolved.url.port || (resolved.url.protocol === 'https:' ? 443 : 80));
        targets.push({ url: resolved.url, pinnedIp: resolved.pinnedIp, family: resolved.family, port });
      } catch {
        /* skip unsafe or invalid candidate */
      }
    }
    if (targets.length === 0) {
      throw problem(502, 'PEER_UNREACHABLE', 'No safe network address available for remote server');
    }

    return {
      peerSecret,
      targets,
      headers: {
        'x-servix-peer-id': opts.identity.installationId,
        'x-servix-target-id': opts.peer.peerInstallationId,
        'x-servix-timestamp': timestamp,
        'x-servix-nonce': nonce,
        'x-servix-signature': signature,
        'x-servix-hmac': hmac,
        'x-servix-key-version': String(opts.peer.credentialVersion),
      },
    };
  }
}
