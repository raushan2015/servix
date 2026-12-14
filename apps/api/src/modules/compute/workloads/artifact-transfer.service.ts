import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable } from '@nestjs/common';
import type { ConnectIdentity, ConnectPeer } from '@servix/database';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { badRequest, notFound, problem } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { openPeerMessage, sealPeerMessage } from '../../connect/shared/connect-crypto.js';
import type { AuthenticatedPeerContext } from '../../connect/shared/peer-auth.guard.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';
import { deriveStreamSessionKey } from '../../connect/streaming/stream-cipher.js';
import { createDecryptTransform, createEncryptTransform } from '../../connect/streaming/stream-pipe.js';
import { lockReservation } from '../reservations/reservation-access.js';
import { ComputeNetworkMonitorService } from '../scheduler/network-monitor.service.js';

const INLINE_THRESHOLD_BYTES = 16 * 1024;
const DEFAULT_CHUNK_BYTES = 256 * 1024;

const uploadMetaSchema = z.object({
  reservationId: z.string().uuid(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  uploadId: z.string().regex(/^[a-zA-Z0-9_-]{8,96}$/),
  offset: z.number().int().min(0),
  totalBytes: z.number().int().min(0).max(2 * 1024 ** 3),
});

export interface TransferableInputArtifact {
  relativePath: string;
  sha256: string;
  sizeBytes?: number;
  dataBase64?: string;
  format?: 'file' | 'tar';
  transferMode?: 'inline' | 'stream' | 'cached';
}

function createRateLimitTransform(bps: number | null | undefined): Transform {
  if (!bps || bps <= 0) {
    return new Transform({
      transform(chunk, _enc, cb) {
        cb(null, chunk);
      },
    });
  }
  let windowStart = Date.now();
  let bytesInWindow = 0;
  return new Transform({
    transform(chunk: Buffer, _enc, cb) {
      bytesInWindow += chunk.length;
      const elapsed = Math.max(1, Date.now() - windowStart);
      const expectedMs = (bytesInWindow / bps) * 1000;
      if (expectedMs > elapsed) {
        setTimeout(() => {
          if (Date.now() - windowStart >= 1000) {
            windowStart = Date.now();
            bytesInWindow = 0;
          }
          cb(null, chunk);
        }, Math.min(2000, expectedMs - elapsed));
      } else {
        if (elapsed >= 1000) {
          windowStart = Date.now();
          bytesInWindow = 0;
        }
        cb(null, chunk);
      }
    },
  });
}

/**
 * Scalable, resumable, encrypted binary artifact transfer for Servix Compute.
 * Avoids buffering multi-megabyte payloads in Base64 JSON or PostgreSQL.
 */
@Injectable()
export class ComputeArtifactTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly peerClient: PeerClientService,
    private readonly hostAgent: HostAgentClient,
    private readonly networkMonitor: ComputeNetworkMonitorService,
  ) {}

  /**
   * Ensure input artifacts > 16 KiB or flagged as `stream` are pre-staged onto the destination peer
   * via encrypted resumable streaming before workload launch, deduplicating by SHA-256 cache.
   */
  async stageInputsOnPeer(opts: {
    orgId: string;
    workloadId: string;
    identity: ConnectIdentity;
    peer: ConnectPeer;
    reservationId: string;
    inputs: TransferableInputArtifact[];
    chunkBytes?: number;
    maxPeerTransferBps?: number | null;
  }): Promise<{ inputs: TransferableInputArtifact[]; totalBytesTransferred: number; durationMs: number }> {
    const out: TransferableInputArtifact[] = [];
    let totalBytesTransferred = 0;
    const started = performance.now();
    const chunkSize = Math.max(32 * 1024, opts.chunkBytes ?? DEFAULT_CHUNK_BYTES);

    for (const item of opts.inputs) {
      const schedCfg = await this.prisma.computeSchedulerConfig.findUnique({
        where: { organizationId: opts.orgId },
        select: { resourceSharingEnabled: true },
      });
      if (!schedCfg?.resourceSharingEnabled) {
        throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Resource sharing disabled before artifact transfer');
      }
      const decodedBytes = item.dataBase64 ? Buffer.from(item.dataBase64, 'base64') : null;
      const totalBytes = decodedBytes ? decodedBytes.length : (item.sizeBytes ?? 0);

      if (decodedBytes && totalBytes <= INLINE_THRESHOLD_BYTES && item.transferMode !== 'stream') {
        out.push(item);
        continue;
      }

      const uploadId = `wla-${opts.workloadId.slice(0, 12)}-${item.sha256.slice(0, 16)}`;
      // 1. Check peer cache / partial upload state (deduplication + resume)
      const head = await this.peerClient.callTrustedPeer<{ cached: boolean; sizeBytes: number; partialBytes: number }>({
        identity: opts.identity,
        peer: opts.peer,
        method: 'POST',
        path: '/api/v1/connect/peer/compute/artifacts/head',
        body: { sha256: item.sha256, uploadId },
        timeoutMs: 8_000,
      });

      if (head.data.cached) {
        out.push({
          relativePath: item.relativePath,
          sha256: item.sha256,
          sizeBytes: head.data.sizeBytes,
          format: item.format ?? 'file',
          transferMode: 'cached',
        });
        continue;
      }

      await this.prisma.computeArtifact.updateMany({
        where: { organizationId: opts.orgId, workloadId: opts.workloadId, direction: 'input', sha256: item.sha256 },
        data: { transferMode: 'stream', transferStatus: 'transferring' },
      });

      let offset = Math.min(totalBytes, Math.max(0, head.data.partialBytes || 0));
      while (offset < totalBytes) {
        const end = Math.min(totalBytes, offset + chunkSize);
        let chunkSource: Readable;
        if (decodedBytes) {
          chunkSource = Readable.from([decodedBytes.subarray(offset, end)]);
        } else {
          // Stream from local host-agent artifact store without loading whole file into API RAM
          const stream = await this.hostAgent.streamGet(
            `/v1/compute/artifacts/download?sha256=${encodeURIComponent(item.sha256)}&offset=${offset}`,
          );
          chunkSource = stream;
          // If reading direct stream from local host-agent, send remainder in a single continuous backpressured pipe
          await this.streamReadableToPeer({
            identity: opts.identity,
            peer: opts.peer,
            source: chunkSource,
            meta: {
              reservationId: opts.reservationId,
              sha256: item.sha256,
              uploadId,
              offset,
              totalBytes,
            },
            maxBps: opts.maxPeerTransferBps,
          });
          totalBytesTransferred += totalBytes - offset;
          offset = totalBytes;
          break;
        }

        await this.streamReadableToPeer({
          identity: opts.identity,
          peer: opts.peer,
          source: chunkSource,
          meta: {
            reservationId: opts.reservationId,
            sha256: item.sha256,
            uploadId,
            offset,
            totalBytes,
          },
          maxBps: opts.maxPeerTransferBps,
        });
        totalBytesTransferred += end - offset;
        offset = end;
        await this.prisma.computeArtifact.updateMany({
          where: { organizationId: opts.orgId, workloadId: opts.workloadId, direction: 'input', sha256: item.sha256 },
          data: { bytesTransferred: BigInt(offset) },
        });
      }

      await this.prisma.computeArtifact.updateMany({
        where: { organizationId: opts.orgId, workloadId: opts.workloadId, direction: 'input', sha256: item.sha256 },
        data: { transferStatus: 'complete', bytesTransferred: BigInt(totalBytes), storageRef: `peer-cas:${item.sha256}` },
      });

      out.push({
        relativePath: item.relativePath,
        sha256: item.sha256,
        sizeBytes: totalBytes,
        format: item.format ?? 'file',
        transferMode: 'stream',
      });
    }

    const durationMs = Math.max(1, performance.now() - started);
    if (totalBytesTransferred > 0) {
      this.networkMonitor.recordTransferMeasurement(opts.peer, {
        success: true,
        bytes: totalBytesTransferred,
        durationMs,
        source: 'measured',
      });
    }
    return { inputs: out, totalBytesTransferred, durationMs };
  }

  private async streamReadableToPeer(opts: {
    identity: ConnectIdentity;
    peer: ConnectPeer;
    source: Readable;
    meta: z.infer<typeof uploadMetaSchema>;
    maxBps?: number | null;
  }): Promise<void> {
    const cleanPath = '/api/v1/connect/peer/compute/artifacts/upload';
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity: opts.identity,
      peer: opts.peer,
      method: 'PUT',
      path: cleanPath,
    });
    const ts = prepared.headers['x-servix-timestamp']!;
    const nonce = prepared.headers['x-servix-nonce']!;
    const sealedMeta = sealPeerMessage(
      prepared.peerSecret,
      nonce,
      `meta:${opts.identity.installationId}:${opts.peer.peerInstallationId}:${ts}:${cleanPath}`,
      JSON.stringify(opts.meta),
    );
    const key = deriveStreamSessionKey(prepared.peerSecret, nonce, cleanPath);
    const target = prepared.targets[0];
    if (!target) {
      key.fill(0);
      throw problem(502, 'PEER_UNREACHABLE', 'Remote Servix server is not reachable');
    }

    try {
      await new Promise<void>((resolve, reject) => {
        const transport = target.url.protocol === 'https:' ? https : http;
        const req = transport.request(
          {
            host: target.pinnedIp,
            port: target.port,
            family: target.family,
            method: 'PUT',
            path: cleanPath,
            timeout: 10 * 60_000,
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
                reject(problem(status, 'ARTIFACT_UPLOAD_FAILED', text || `Remote returned ${status}`));
                return;
              }
              resolve();
            });
          },
        );
        req.on('error', (err) => reject(problem(502, 'PEER_UNREACHABLE', err.message)));
        const limiter = createRateLimitTransform(opts.maxBps);
        const enc = createEncryptTransform(key, 1);
        pipeline(opts.source, limiter, enc, req).catch(reject);
      });
    } finally {
      key.fill(0);
    }
  }

  /** Destination peer handler: query whether SHA-256 artifact is cached or partially staged. */
  async handlePeerArtifactHead(ctx: AuthenticatedPeerContext, sha256: string, uploadId?: string) {
    if (!ctx.peer.inboundPermissions.includes('compute:artifacts:transfer')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:artifacts:transfer permission');
    }
    const schedCfg = await this.prisma.computeSchedulerConfig.findUnique({
      where: { organizationId: ctx.identity.organizationId },
      select: { resourceSharingEnabled: true },
    });
    if (!schedCfg?.resourceSharingEnabled) {
      throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Destination resource sharing is disabled');
    }
    const qs = new URLSearchParams({ sha256 });
    if (uploadId) qs.set('uploadId', uploadId);
    return this.hostAgent.get<{ cached: boolean; sizeBytes: number; partialBytes: number }>(
      `/v1/compute/artifacts/status?${qs.toString()}`,
    );
  }

  /** Destination peer handler: decrypt-pipe uploaded artifact chunks directly to host-agent disk store. */
  async handlePeerArtifactUpload(ctx: AuthenticatedPeerContext, req: Request) {
    if (!ctx.peer.inboundPermissions.includes('compute:artifacts:transfer')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:artifacts:transfer permission');
    }
    const sealedMeta = req.header('x-servix-peer-meta')?.trim();
    if (!sealedMeta) throw badRequest('VALIDATION_FAILED', 'Missing encrypted artifact upload metadata');

    const cleanPath = '/api/v1/connect/peer/compute/artifacts/upload';
    const ts = req.header('x-servix-timestamp')?.trim() ?? '';
    let meta: z.infer<typeof uploadMetaSchema>;
    try {
      const plain = openPeerMessage(
        ctx.peerSecret,
        ctx.nonce,
        `meta:${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${cleanPath}`,
        sealedMeta,
      );
      meta = uploadMetaSchema.parse(JSON.parse(plain));
    } catch {
      throw problem(400, 'PEER_FRAME_INVALID', 'Invalid encrypted artifact upload metadata');
    }

    const resvCheck = await this.prisma.$transaction(async (tx) => {
      const schedCfg = await tx.computeSchedulerConfig.findUnique({
        where: { organizationId: ctx.identity.organizationId },
        select: { resourceSharingEnabled: true },
      });
      if (!schedCfg?.resourceSharingEnabled) {
        throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Destination resource sharing is disabled');
      }
      const resv = await lockReservation(tx, meta.reservationId, ctx.identity.organizationId);
      if (!resv) throw notFound('Reservation');
      if (resv.requestingInstallationId !== ctx.peer.peerInstallationId) {
        throw problem(403, 'RESERVATION_OWNERSHIP_DENIED', 'Reservation belongs to a different requesting peer');
      }
      if (!['accepted', 'active'].includes(resv.state) || resv.expiresAt <= new Date()) {
        throw problem(409, 'RESERVATION_NOT_READY', 'Reservation is not active for artifact transfer');
      }
      if (BigInt(meta.totalBytes) > resv.storageBytes) {
        throw badRequest('ARTIFACT_STORAGE_EXCEEDED', 'Artifact size exceeds reservation storage allocation');
      }
      return { maxBytes: Number(resv.storageBytes) };
    });

    const policy = await this.prisma.computeContributionPolicy.findUnique({
      where: { organizationId: ctx.identity.organizationId },
      select: { maxPeerTransferBps: true },
    });

    const key = deriveStreamSessionKey(ctx.peerSecret, ctx.nonce, cleanPath);
    const dec = createDecryptTransform(key, 1);
    const limiter = createRateLimitTransform(policy?.maxPeerTransferBps ? Number(policy.maxPeerTransferBps) : null);
    req.pipe(dec).pipe(limiter);
    try {
      const qs = new URLSearchParams({
        sha256: meta.sha256,
        uploadId: meta.uploadId,
        offset: String(meta.offset),
        totalBytes: String(meta.totalBytes),
        maxBytes: String(resvCheck.maxBytes),
      });
      return await this.hostAgent.streamPut<{ sha256: string; sizeBytes: number; bytesReceived: number; complete: boolean }>(
        `/v1/compute/artifacts/upload?${qs.toString()}`,
        limiter,
      );
    } finally {
      key.fill(0);
    }
  }

  /** Destination peer handler: stream cached output artifact back to authorized origin peer. */
  async handlePeerArtifactDownload(ctx: AuthenticatedPeerContext, sha256: string, offset: number, toRes: Response): Promise<void> {
    if (
      !ctx.peer.inboundPermissions.includes('compute:artifacts:transfer') &&
      !ctx.peer.inboundPermissions.includes('compute:workloads:read')
    ) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer lacks compute:artifacts:transfer permission');
    }
    const schedCfg = await this.prisma.computeSchedulerConfig.findUnique({
      where: { organizationId: ctx.identity.organizationId },
      select: { resourceSharingEnabled: true },
    });
    if (!schedCfg?.resourceSharingEnabled) {
      throw problem(403, 'RESOURCE_SHARING_DISABLED', 'Destination resource sharing is disabled');
    }
    const art = await this.prisma.computeArtifact.findFirst({
      where: {
        organizationId: ctx.identity.organizationId,
        sha256,
        workload: { remoteOriginPeerInstallationId: ctx.peer.peerInstallationId },
      },
      select: { id: true, sizeBytes: true },
    });
    if (!art) throw notFound('Workload artifact');

    const agentRes = await this.hostAgent.streamGet(
      `/v1/compute/artifacts/download?sha256=${encodeURIComponent(sha256)}&offset=${Math.max(0, offset)}`,
    );
    const cleanPath = '/api/v1/connect/peer/compute/artifacts/download';
    toRes.setHeader('content-type', 'application/octet-stream');
    toRes.setHeader('cache-control', 'private, no-store');
    toRes.setHeader('x-servix-sha256', sha256);

    const key = deriveStreamSessionKey(ctx.peerSecret, ctx.nonce, cleanPath);
    const enc = createEncryptTransform(key, 2);
    try {
      await pipeline(agentRes, enc, toRes);
    } finally {
      key.fill(0);
    }
  }

  /** Pull a peer-stored output artifact stream directly to an HTTP Response on origin (no DB/RAM blob buffering). */
  async downloadArtifactToClient(orgId: string, workloadId: string, sha256: string, toRes: Response): Promise<void> {
    const art = await this.prisma.computeArtifact.findFirst({
      where: { organizationId: orgId, workloadId, sha256 },
      include: { workload: { select: { executionInstallationId: true, attempts: { orderBy: { attemptNumber: 'desc' }, take: 1 } } } },
    });
    if (!art) throw notFound('Workload artifact');

    if (art.storageRef?.startsWith('inline:')) {
      const buf = Buffer.from(art.storageRef.slice('inline:'.length), 'base64');
      toRes.setHeader('content-type', 'application/octet-stream');
      toRes.setHeader('content-length', String(buf.length));
      toRes.setHeader('content-disposition', `attachment; filename="${art.relativePath.split('/').pop() || 'artifact.bin'}"`);
      toRes.end(buf);
      return;
    }

    const identity = await this.prisma.connectIdentity.findUnique({ where: { organizationId: orgId } });
    const execId = art.workload.executionInstallationId;
    if (!identity || !execId || execId === identity.installationId) {
      toRes.setHeader('content-disposition', `attachment; filename="${art.relativePath.split('/').pop() || 'artifact.bin'}"`);
      await this.hostAgent.download(`/v1/compute/artifacts/download?sha256=${encodeURIComponent(sha256)}&offset=0`, toRes);
      return;
    }

    const peer = await this.prisma.connectPeer.findFirst({
      where: { organizationId: orgId, peerInstallationId: execId, trustStatus: 'trusted' },
    });
    if (!peer) throw problem(502, 'PEER_UNREACHABLE', 'Destination peer holding artifact is unavailable');

    const cleanPath = '/api/v1/connect/peer/compute/artifacts/download';
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity,
      peer,
      method: 'POST',
      path: cleanPath,
    });
    const ts = prepared.headers['x-servix-timestamp']!;
    const nonce = prepared.headers['x-servix-nonce']!;
    const sealedBody = JSON.stringify({
      sealed: sealPeerMessage(
        prepared.peerSecret,
        nonce,
        `${identity.installationId}:${peer.peerInstallationId}:${ts}:${cleanPath}`,
        JSON.stringify({ sha256, offset: 0 }),
      ),
    });
    const key = deriveStreamSessionKey(prepared.peerSecret, nonce, cleanPath);
    const target = prepared.targets[0];
    if (!target) {
      key.fill(0);
      throw problem(502, 'PEER_UNREACHABLE', 'Peer unreachable');
    }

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
            headers: {
              ...prepared.headers,
              host: target.url.host,
              'x-servix-raw-stream': '1',
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(sealedBody, 'utf8'),
            },
            ...(target.url.protocol === 'https:' ? { servername: target.url.hostname, rejectUnauthorized: true } : {}),
          },
          (res) => {
            if ((res.statusCode ?? 500) >= 300) {
              reject(problem(res.statusCode ?? 502, 'PEER_DOWNLOAD_FAILED', 'Remote artifact download failed'));
              return;
            }
            toRes.setHeader('content-type', 'application/octet-stream');
            toRes.setHeader('content-disposition', `attachment; filename="${art.relativePath.split('/').pop() || 'artifact.bin'}"`);
            toRes.setHeader('cache-control', 'private, no-store');
            const dec = createDecryptTransform(key, 2);
            pipeline(res, dec, toRes).then(() => resolve(), reject);
          },
        );
        req.on('error', reject);
        req.write(sealedBody);
        req.end();
      });
    } finally {
      key.fill(0);
    }
  }

  /** Host-side streaming upload endpoint so Web/SDK clients can upload large input artifacts prior to submission. */
  async stageClientInputToLocalCache(sha256: string, totalBytes: number, fromReq: Request) {
    const uploadId = `cli-${randomUUID().slice(0, 12)}`;
    const qs = new URLSearchParams({
      sha256,
      uploadId,
      offset: '0',
      totalBytes: String(totalBytes),
      maxBytes: String(totalBytes),
    });
    return this.hostAgent.streamPut<{ sha256: string; sizeBytes: number; complete: boolean }>(
      `/v1/compute/artifacts/upload?${qs.toString()}`,
      fromReq,
    );
  }

  /** Fetch a verified output artifact (inline, local host-agent CAS, or encrypted peer download) into memory up to `maxBytes`. */
  async fetchOutputArtifactBuffer(
    orgId: string,
    workloadId: string,
    sha256: string,
    maxBytes = 32 * 1024 * 1024,
  ): Promise<Buffer> {
    const art = await this.prisma.computeArtifact.findFirst({
      where: { organizationId: orgId, workloadId, sha256 },
      include: { workload: { select: { executionInstallationId: true } } },
    });
    if (!art) throw notFound('Workload artifact');

    if (art.storageRef?.startsWith('inline:')) {
      const buf = Buffer.from(art.storageRef.slice('inline:'.length), 'base64');
      if (buf.length > maxBytes) throw badRequest('ARTIFACT_TOO_LARGE', 'Artifact exceeds memory read budget');
      return buf;
    }

    const identity = await this.prisma.connectIdentity.findUnique({ where: { organizationId: orgId } });
    const execId = art.workload.executionInstallationId;
    const chunks: Buffer[] = [];
    let total = 0;

    if (!identity || !execId || execId === identity.installationId) {
      const stream = await this.hostAgent.streamGet(`/v1/compute/artifacts/download?sha256=${encodeURIComponent(sha256)}&offset=0`);
      for await (const c of stream) {
        const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
        total += buf.length;
        if (total > maxBytes) throw badRequest('ARTIFACT_TOO_LARGE', 'Artifact exceeds memory read budget');
        chunks.push(buf);
      }
      const full = Buffer.concat(chunks);
      if (createHash('sha256').update(full).digest('hex') !== sha256) {
        throw badRequest('ARTIFACT_CHECKSUM_MISMATCH', 'Local CAS artifact checksum mismatch');
      }
      return full;
    }

    const peer = await this.prisma.connectPeer.findFirst({
      where: { organizationId: orgId, peerInstallationId: execId, trustStatus: 'trusted' },
    });
    if (!peer) throw problem(502, 'PEER_UNREACHABLE', 'Destination peer holding artifact is unavailable');

    const cleanPath = '/api/v1/connect/peer/compute/artifacts/download';
    const prepared = await this.peerClient.prepareSignedPeerStreamRequest({
      identity,
      peer,
      method: 'POST',
      path: cleanPath,
    });
    const ts = prepared.headers['x-servix-timestamp']!;
    const nonce = prepared.headers['x-servix-nonce']!;
    const sealedBody = JSON.stringify({
      sealed: sealPeerMessage(
        prepared.peerSecret,
        nonce,
        `${identity.installationId}:${peer.peerInstallationId}:${ts}:${cleanPath}`,
        JSON.stringify({ sha256, offset: 0 }),
      ),
    });
    const key = deriveStreamSessionKey(prepared.peerSecret, nonce, cleanPath);
    const target = prepared.targets[0];
    if (!target) {
      key.fill(0);
      throw problem(502, 'PEER_UNREACHABLE', 'Peer unreachable');
    }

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
            timeout: 120_000,
            headers: {
              ...prepared.headers,
              host: target.url.host,
              'x-servix-raw-stream': '1',
              'content-type': 'application/json',
              'content-length': Buffer.byteLength(sealedBody, 'utf8'),
            },
            ...(target.url.protocol === 'https:' ? { servername: target.url.hostname, rejectUnauthorized: true } : {}),
          },
          (res) => {
            if ((res.statusCode ?? 500) >= 300) {
              reject(problem(res.statusCode ?? 502, 'PEER_DOWNLOAD_FAILED', 'Remote artifact download failed'));
              return;
            }
            const dec = createDecryptTransform(key, 2);
            res.pipe(dec);
            dec.on('data', (c: Buffer) => {
              total += c.length;
              if (total > maxBytes) {
                dec.destroy(new Error('Artifact exceeds maxBytes'));
                return;
              }
              chunks.push(c);
            });
            dec.on('end', () => resolve());
            dec.on('error', reject);
          },
        );
        req.on('error', reject);
        req.write(sealedBody);
        req.end();
      });
      const full = Buffer.concat(chunks);
      if (createHash('sha256').update(full).digest('hex') !== sha256) {
        throw badRequest('ARTIFACT_CHECKSUM_MISMATCH', 'Remote artifact checksum mismatch');
      }
      return full;
    } finally {
      key.fill(0);
    }
  }
}
