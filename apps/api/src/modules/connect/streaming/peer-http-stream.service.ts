// Author: RAUSHAN KUMAR CHAUDHARY
import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';
import { Inject, Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import { can, opens, type Area, type Permission } from '@servix/permissions';
import type { ConnectScope } from '@servix/types';
import type { Request, Response } from 'express';
import { StepUpService } from '../../../core/auth/step-up.js';
import { currentContext, currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { notFound, problem } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { sealPeerMessage, sha256Hex } from '../shared/connect-crypto.js';
import { ConnectIdentityService } from '../shared/connect-identity.service.js';
import { supportsRemoteAdminProtocol } from '../shared/connect-mapper.js';
import type { AuthenticatedPeerContext } from '../shared/peer-auth.guard.js';
import { PeerClientService } from '../shared/peer-client.service.js';
import { deriveStreamSessionKey } from './stream-cipher.js';
import { createDecryptTransform, createEncryptTransform } from './stream-pipe.js';

export interface AuthorizedOriginTransfer {
  orgId: string;
  userId: string;
  userName: string;
  email: string;
  role: string;
  stepUpProof?: { verifiedAt: string; method: 'password_step_up' | 'mobile_bearer' };
  identity: ConnectIdentity;
  peer: ConnectPeer;
}

@Injectable()
export class PeerHttpStreamService {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly stepUp: StepUpService,
    private readonly identityService: ConnectIdentityService,
    private readonly peerClient: PeerClientService,
    private readonly agent: HostAgentClient,
  ) {}

  async authorizeOrigin(opts: {
    peerId: string;
    scope: ConnectScope;
    localPermission: Permission;
    localArea?: Area;
    requireStepUp?: boolean;
  }): Promise<AuthorizedOriginTransfer> {
    const ctx = currentContext();
    const orgId = currentOrgId();
    if (!ctx.hostOwner || !ctx.userId || !ctx.role) {
      throw problem(403, 'FORBIDDEN', 'Remote server access requires a host-owner workspace member');
    }
    if (!can(ctx.role, opts.localPermission, { hostOwner: true })) {
      throw problem(403, 'FORBIDDEN', `Your role does not permit this operation (${opts.localPermission})`);
    }
    if (ctx.readOnlyKey && opts.localPermission.endsWith(':manage')) {
      throw problem(403, 'API_KEY_READ_ONLY', 'This API key only reads, and this operation modifies files');
    }
    if (opts.localArea && !opens(ctx.role, ctx.areas ?? [], opts.localArea)) {
      throw problem(403, 'AREA_NOT_ALLOWED', 'This part of the server was not given to your account.');
    }

    const peer = await this.db.connectPeer.findFirst({ where: { id: opts.peerId } });
    if (!peer) throw notFound('Connected server not found');
    if (peer.trustStatus !== 'trusted') {
      throw problem(403, 'PEER_REVOKED', 'This peer connection has been revoked');
    }
    if (!supportsRemoteAdminProtocol(peer.protocolVersion)) {
      throw problem(409, 'PROTOCOL_UPGRADE_REQUIRED', 'Connected server does not support remote file/stream transfers');
    }

    if (!can(ctx.role, 'connect:view_remote', { hostOwner: true })) {
      const grant = await this.db.connectPeerGrant.findFirst({
        where: { peerId: peer.id, userId: ctx.userId },
        select: { id: true },
      });
      if (!grant) {
        throw problem(403, 'REMOTE_ACCESS_DENIED', 'Your account has not been granted access to this connected server');
      }
    }

    if (!peer.outboundPermissions.includes(opts.scope)) {
      throw problem(403, 'PEER_SCOPE_DENIED', `Remote server "${peer.displayName}" has not granted "${opts.scope}".`);
    }

    const stepUpUntil = await this.stepUp.until(ctx.sessionId);
    if (opts.requireStepUp && !stepUpUntil) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }

    const identity = await this.identityService.ensureIdentity(orgId);
    return {
      orgId,
      userId: ctx.userId,
      userName: ctx.userName ?? 'Servix User',
      email: ctx.email ?? ctx.userId,
      role: ctx.role,
      identity,
      peer,
      ...(stepUpUntil
        ? {
            stepUpProof: {
              verifiedAt: new Date().toISOString(),
              method: ctx.mobileBearerSession ? 'mobile_bearer' : 'password_step_up',
            },
          }
        : {}),
    };
  }

  /**
   * Origin: issues an authenticated POST to Destination and streams its encrypted chunk response
   * straight to the Express Response with zero intermediate buffering.
   */
  async pipeDownloadFromPeer(opts: {
    auth: AuthorizedOriginTransfer;
    peerPath: string;
    payload: unknown;
    toRes: Response;
  }): Promise<void> {
    const cleanPath = opts.peerPath.split('?')[0]!;
    await this.executeSignedPostDownload(opts.auth, cleanPath, opts.payload, opts.toRes);
  }

  private async executeSignedPostDownload(
    auth: AuthorizedOriginTransfer,
    cleanPath: string,
    payload: unknown,
    toRes: Response,
  ): Promise<void> {
    // Use raw-stream header so signature binds cleanly without needing double-signing passes,
    // while `sealed` body still carries full AES-256-GCM AEAD + replay nonce binding!
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity: auth.identity,
      peer: auth.peer,
      method: 'POST',
      path: cleanPath,
    });
    const ts = prepared.headers['x-servix-timestamp']!;
    const nonce = prepared.headers['x-servix-nonce']!;
    const sealedBody = JSON.stringify({
      sealed: sealPeerMessage(
        prepared.peerSecret,
        nonce,
        `${auth.identity.installationId}:${auth.peer.peerInstallationId}:${ts}:${cleanPath}`,
        JSON.stringify(payload),
      ),
    });

    const headers: Record<string, string | number> = {
      ...prepared.headers,
      'x-servix-raw-stream': '1',
      'content-type': 'application/json',
      'content-length': Buffer.byteLength(sealedBody, 'utf8'),
    };
    const key = deriveStreamSessionKey(prepared.peerSecret, nonce, cleanPath);

    let lastErr: unknown;
    for (const target of prepared.targets) {
      try {
        await new Promise<void>((resolve, reject) => {
          const transport = target.url.protocol === 'https:' ? https : http;
          const req = transport.request(
            {
              host: target.pinnedIp,
              port: target.port,
              family: target.family,
              method: 'POST',
              path: cleanPath,
              timeout: 10 * 60_000,
              headers: { ...headers, host: target.url.host },
              ...(target.url.protocol === 'https:'
                ? { servername: target.url.hostname, rejectUnauthorized: true }
                : {}),
            },
            (res) => {
              const status = res.statusCode ?? 500;
              if (status >= 300) {
                let errText = '';
                res.on('data', (c) => (errText += c));
                res.on('end', () => {
                  try {
                    const p = JSON.parse(errText) as { code?: string; detail?: string; message?: string };
                    reject(problem(status, p.code ?? 'PEER_TRANSFER_FAILED', p.detail ?? p.message ?? 'Remote transfer failed'));
                  } catch {
                    reject(problem(status, 'PEER_TRANSFER_FAILED', `Remote server returned ${status}`));
                  }
                });
                return;
              }
              for (const [hdr, outHdr] of [
                ['x-servix-file-range', 'content-range'],
                ['x-servix-file-accept-ranges', 'accept-ranges'],
                ['x-servix-file-ct', 'content-type'],
                ['x-servix-file-len', 'content-length'],
                ['x-servix-file-disp', 'content-disposition'],
                ['x-servix-file-xcto', 'x-content-type-options'],
                ['x-servix-file-csp', 'content-security-policy'],
              ] as const) {
                const v = res.headers[hdr];
                if (typeof v === 'string') toRes.setHeader(outHdr, v);
              }
              const range = res.headers['x-servix-file-range'];
              if (typeof range === 'string') toRes.statusCode = range.startsWith('bytes */') ? 416 : 206;
              toRes.setHeader('cache-control', 'private, no-store');
              const dec = createDecryptTransform(key, 2);
              pipeline(res, dec, toRes).then(() => resolve(), reject);
            },
          );
          req.on('error', reject);
          req.write(sealedBody);
          req.end();
        });
        key.fill(0);
        return;
      } catch (err) {
        lastErr = err;
        if (err && typeof err === 'object' && 'status' in err) {
          const st = (err as { status: number }).status;
          if (st >= 400 && st < 500) {
            key.fill(0);
            throw err;
          }
        }
      }
    }
    key.fill(0);
    throw lastErr ?? problem(502, 'PEER_UNREACHABLE', 'Remote Servix server is not reachable');
  }

  /** Origin: encrypt-pipes Express Request upload body straight to Destination peer PUT endpoint. */
  async pipeUploadToPeer<T>(opts: {
    auth: AuthorizedOriginTransfer;
    peerPath: string;
    meta: unknown;
    fromReq: Request;
  }): Promise<T> {
    const cleanPath = opts.peerPath.split('?')[0]!;
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity: opts.auth.identity,
      peer: opts.auth.peer,
      method: 'PUT',
      path: cleanPath,
    });
    const ts = prepared.headers['x-servix-timestamp']!;
    const nonce = prepared.headers['x-servix-nonce']!;
    const sealedMeta = sealPeerMessage(
      prepared.peerSecret,
      nonce,
      `meta:${opts.auth.identity.installationId}:${opts.auth.peer.peerInstallationId}:${ts}:${cleanPath}`,
      JSON.stringify(opts.meta),
    );
    const key = deriveStreamSessionKey(prepared.peerSecret, nonce, cleanPath);
    const target = prepared.targets[0];
    if (!target) {
      key.fill(0);
      throw problem(502, 'PEER_UNREACHABLE', 'Remote Servix server is not reachable');
    }

    try {
      return await new Promise<T>((resolve, reject) => {
        const transport = target.url.protocol === 'https:' ? https : http;
        const req = transport.request(
          {
            host: target.pinnedIp,
            port: target.port,
            family: target.family,
            method: 'PUT',
            path: cleanPath,
            timeout: 30 * 60_000,
            headers: {
              ...prepared.headers,
              host: target.url.host,
              'x-servix-raw-stream': '1',
              'x-servix-peer-meta': sealedMeta,
              'content-type': 'application/octet-stream',
            },
            ...(target.url.protocol === 'https:'
              ? { servername: target.url.hostname, rejectUnauthorized: true }
              : {}),
          },
          (res) => {
            const status = res.statusCode ?? 500;
            let text = '';
            res.on('data', (c) => (text += c));
            res.on('end', () => {
              if (status >= 300) {
                try {
                  const p = JSON.parse(text) as { code?: string; detail?: string; message?: string };
                  reject(problem(status, p.code ?? 'PEER_UPLOAD_FAILED', p.detail ?? p.message ?? 'Remote upload failed'));
                } catch {
                  reject(problem(status, 'PEER_UPLOAD_FAILED', `Remote server returned ${status}`));
                }
                return;
              }
              try {
                resolve(JSON.parse(text) as T);
              } catch {
                reject(problem(502, 'PEER_UPLOAD_FAILED', 'Invalid response from remote server'));
              }
            });
          },
        );
        req.on('error', () => reject(problem(502, 'PEER_UNREACHABLE', 'Upload interrupted')));
        const enc = createEncryptTransform(key, 1);
        pipeline(opts.fromReq, enc, req).catch(reject);
      });
    } finally {
      key.fill(0);
    }
  }

  /** Destination: encrypt-pipes HostAgent streamGet response straight out to Peer HTTP response. */
  async streamAgentToPeerResponse(
    ctx: AuthenticatedPeerContext,
    cleanPath: string,
    agentPath: string,
    toRes: Response,
    range?: string,
  ): Promise<void> {
    const agentRes = await this.agent.streamGet(agentPath, undefined, range);
    for (const [inHdr, outHdr] of [
      ['content-range', 'x-servix-file-range'],
      ['accept-ranges', 'x-servix-file-accept-ranges'],
      ['content-type', 'x-servix-file-ct'],
      ['content-length', 'x-servix-file-len'],
      ['content-disposition', 'x-servix-file-disp'],
      ['x-content-type-options', 'x-servix-file-xcto'],
      ['content-security-policy', 'x-servix-file-csp'],
    ] as const) {
      const v = agentRes.headers[inHdr];
      if (typeof v === 'string') toRes.setHeader(outHdr, v);
    }
    toRes.setHeader('content-type', 'application/octet-stream');
    toRes.setHeader('cache-control', 'private, no-store');

    const key = deriveStreamSessionKey(ctx.peerSecret, ctx.nonce, cleanPath);
    const enc = createEncryptTransform(key, 2);
    try {
      await pipeline(agentRes, enc, toRes);
    } finally {
      key.fill(0);
    }
  }

  /** Destination: decrypt-pipes Peer HTTP upload request straight to HostAgent PUT Unix socket. */
  async streamPeerUploadToAgent<T>(
    ctx: AuthenticatedPeerContext,
    cleanPath: string,
    agentPath: string,
    fromReq: Request,
  ): Promise<T> {
    const key = deriveStreamSessionKey(ctx.peerSecret, ctx.nonce, cleanPath);
    const dec = createDecryptTransform(key, 1);
    fromReq.pipe(dec);
    try {
      return await this.agent.streamPut<T>(agentPath, dec);
    } finally {
      key.fill(0);
    }
  }
}
