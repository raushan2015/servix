// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, HttpCode, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  containerTransferSchema,
  createComputeReservationSchema,
  peerStealRequestSchema,
  peerSubmitWorkloadSchema,
  renewComputeReservationSchema,
} from '@servix/validation';
import { z } from 'zod';
import { Public } from '../../core/auth/decorators.js';
import { problem } from '../../core/errors/problem.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { openPeerMessage, sealPeerMessage } from '../connect/shared/connect-crypto.js';
import { PeerAuthGuard, type PeerRequest } from '../connect/shared/peer-auth.guard.js';
import { HandlePeerComputeCapacityCommand } from './peer/commands/handle-peer-capacity.command.js';
import { HandlePeerComputeReservationCommand } from './reservations/commands/handle-peer-reservation.command.js';
import { ReleaseComputeReservationCommand } from './reservations/commands/release-reservation.command.js';
import { RenewComputeReservationCommand } from './reservations/commands/renew-reservation.command.js';
import { ComputeArtifactTransferService } from './workloads/artifact-transfer.service.js';
import { ComputeWorkloadOrchestratorService } from './workloads/workload-orchestrator.service.js';
import { ComputeServiceReplicationService } from './services/service-replication.service.js';
import { ComputeWorkloadMigrationService } from './migration/workload-migration.service.js';

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const sealedBodySchema = z.object({ sealed: z.string().min(16).max(32 * 1024 * 1024) });
type SealedBody = z.infer<typeof sealedBodySchema>;

function unwrapFrame<T>(req: PeerRequest, body: SealedBody, schema: z.ZodType<T>): T {
  const ctx = req.connectPeer!;
  const ts = req.header('x-servix-timestamp')?.trim() ?? '';
  const path = req.originalUrl.split('?')[0] ?? req.path;
  const aad = `${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${path}`;
  let plain: string;
  try {
    plain = openPeerMessage(ctx.peerSecret, ctx.nonce, aad, body.sealed);
  } catch {
    throw problem(400, 'PEER_FRAME_INVALID', 'Could not decrypt authenticated peer compute message');
  }
  const parsed = schema.safeParse(JSON.parse(plain));
  if (!parsed.success) {
    throw problem(400, 'VALIDATION_FAILED', 'Invalid peer compute request payload');
  }
  return parsed.data;
}

function peerCaller(ctx: NonNullable<PeerRequest['connectPeer']>) {
  return {
    orgId: ctx.identity.organizationId,
    peerId: ctx.peer.id,
    requestingInstallationId: ctx.peer.peerInstallationId,
    inboundPermissions: ctx.peer.inboundPermissions,
    enforcePeerGrant: true as const,
  };
}

function wrapFrame(req: PeerRequest, payload: unknown): { sealed: string } {
  const ctx = req.connectPeer!;
  const ts = req.header('x-servix-timestamp')?.trim() ?? '';
  const path = req.originalUrl.split('?')[0] ?? req.path;
  const aad = `res:${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${path}`;
  return {
    sealed: sealPeerMessage(ctx.peerSecret, ctx.nonce, aad, JSON.stringify(payload)),
  };
}

@ApiTags('Servix Compute')
@Public()
@UseGuards(PeerAuthGuard)
@Controller('connect/peer/compute')
export class ComputePeerController {
  constructor(
    private readonly handleCapacityCmd: HandlePeerComputeCapacityCommand,
    private readonly handleReservationCmd: HandlePeerComputeReservationCommand,
    private readonly renewReservationCmd: RenewComputeReservationCommand,
    private readonly releaseReservationCmd: ReleaseComputeReservationCommand,
    private readonly orchestrator: ComputeWorkloadOrchestratorService,
    private readonly artifactTransfer: ComputeArtifactTransferService,
    private readonly serviceReplication: ComputeServiceReplicationService,
    private readonly migrationService: ComputeWorkloadMigrationService,
  ) {}

  @Post('capacity')
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange authenticated Compute hardware inventory and eligible capacity advertisement' })
  async capacity(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    unwrapFrame(req, body, z.object({ requestedAt: z.string().optional() }));
    const result = await this.handleCapacityCmd.execute(req.connectPeer!);
    return wrapFrame(req, result);
  }

  @Post('reservations')
  @HttpCode(200)
  @ApiOperation({ summary: 'Request an atomic destination-owned Compute resource reservation from a peer' })
  async reserve(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(req, body, createComputeReservationSchema);
    const result = await this.handleReservationCmd.execute(req.connectPeer!, frame);
    return wrapFrame(req, result);
  }

  @Post('reservations/:id/renew')
  @HttpCode(200)
  @ApiOperation({ summary: 'Renew a peer-held Compute reservation lease' })
  async renew(
    @Req() req: PeerRequest,
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const ctx = req.connectPeer!;
    if (!ctx.peer.inboundPermissions.includes('compute:diagnostics:run') && !ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized to renew compute reservations');
    }
    const frame = unwrapFrame(req, body, renewComputeReservationSchema);
    const result = await this.renewReservationCmd.execute(id, frame, peerCaller(ctx));
    return wrapFrame(req, result);
  }

  @Post('reservations/:id/release')
  @HttpCode(200)
  @ApiOperation({ summary: 'Release a peer-held Compute reservation' })
  async release(
    @Req() req: PeerRequest,
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const ctx = req.connectPeer!;
    if (!ctx.peer.inboundPermissions.includes('compute:diagnostics:run') && !ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized to release compute reservations');
    }
    unwrapFrame(req, body, z.object({}));
    const result = await this.releaseReservationCmd.execute(id, peerCaller(ctx));
    return wrapFrame(req, result);
  }

  @Post('workloads')
  @HttpCode(200)
  @ApiOperation({ summary: 'Submit an authenticated cooperative workload attempt to run on this destination server' })
  async submitWorkload(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(req, body, peerSubmitWorkloadSchema);
    const result = await this.orchestrator.handleIncomingPeerWorkload(req.connectPeer!, frame);
    return wrapFrame(req, result);
  }

  @Post('workloads/:id/status')
  @HttpCode(200)
  @ApiOperation({ summary: 'Inspect status, logs tail, and output manifest of a peer-owned remote workload' })
  async workloadStatus(
    @Req() req: PeerRequest,
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const frame = unwrapFrame(req, body, z.object({ verifyRuntime: z.boolean().optional() }));
    const result = await this.orchestrator.handlePeerWorkloadStatus(req.connectPeer!, id, frame.verifyRuntime);
    return wrapFrame(req, result);
  }

  @Post('workloads/:id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a peer-owned remote workload' })
  async cancelWorkload(
    @Req() req: PeerRequest,
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const ctx = req.connectPeer!;
    if (!ctx.peer.inboundPermissions.includes('compute:workloads:cancel') && !ctx.peer.inboundPermissions.includes('compute:workloads:execute')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized to cancel remote workloads');
    }
    const frame = unwrapFrame(req, body, z.object({ attemptId: z.string().uuid(), reservationId: z.string().uuid() }));
    const result = await this.orchestrator.cancelWorkload(ctx.identity.organizationId, id, {
      peerOriginInstallationId: ctx.peer.peerInstallationId,
      peerAttemptId: frame.attemptId,
      peerReservationId: frame.reservationId,
    });
    return wrapFrame(req, result);
  }

  @Post('steal')
  @HttpCode(200)
  @ApiOperation({ summary: 'Atomically claim pending work-steal-eligible tasks from an overloaded peer' })
  async stealWork(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(req, body, peerStealRequestSchema);
    const result = await this.orchestrator.handlePeerStealRequest(req.connectPeer!, frame);
    return wrapFrame(req, result);
  }

  @Post('probe')
  @HttpCode(200)
  @ApiOperation({ summary: 'Lightweight bounded peer link latency/throughput probe' })
  async probe(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(req, body, z.object({ payload: z.string().max(65_536) }));
    return wrapFrame(req, { echoBytes: frame.payload.length, respondedAt: new Date().toISOString() });
  }

  @Post('artifacts/head')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check whether a SHA-256 input artifact is already cached or partially uploaded on peer' })
  async artifactHead(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(
      req,
      body,
      z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), uploadId: z.string().max(96).optional() }),
    );
    const res = await this.artifactTransfer.handlePeerArtifactHead(req.connectPeer!, frame.sha256, frame.uploadId);
    return wrapFrame(req, res);
  }

  @Put('artifacts/upload')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive encrypted chunked binary artifact upload directly into destination host-agent CAS' })
  async artifactUpload(@Req() req: PeerRequest): Promise<{ sha256: string; sizeBytes: number; bytesReceived: number; complete: boolean }> {
    return this.artifactTransfer.handlePeerArtifactUpload(req.connectPeer!, req as Request);
  }

  @Post('artifacts/download')
  @HttpCode(200)
  @ApiOperation({ summary: 'Stream cached output artifact back to authorized origin peer over encrypted channel' })
  @ApiOkResponse({ description: 'AEAD encrypted artifact binary stream', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } })
  async artifactDownload(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
    @Res() res: Response,
  ): Promise<void> {
    const frame = unwrapFrame(
      req,
      body,
      z.object({ sha256: z.string().regex(/^[a-f0-9]{64}$/), offset: z.number().int().min(0).default(0) }),
    );
    await this.artifactTransfer.handlePeerArtifactDownload(req.connectPeer!, frame.sha256, frame.offset, res);
  }

  @Post('services/replicas')
  @HttpCode(200)
  @ApiOperation({ summary: 'Start an isolated stateless service replica container under an accepted reservation' })
  async startServiceReplica(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(
      req,
      body,
      z.object({
        serviceId: z.string().uuid(),
        reservationId: z.string().uuid(),
        image: z.string().min(1).max(256),
        imageDigest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
        servicePort: z.number().int().min(80).max(65535),
        env: z.record(z.string().regex(/^[A-Z_][A-Z0-9_]{0,63}$/), z.string().max(4096)).optional(),
        healthCheckPath: z.string().min(1).max(256),
        command: z.array(z.string()).default([]),
        arguments: z.array(z.string()).default([]),
        cpuMillicores: z.number().int().min(100),
        memoryBytes: z.number().int().min(32 * 1024 * 1024),
        expectedConfigRevision: z.number().int().optional(),
      }),
    );
    const result = await this.serviceReplication.handlePeerStartReplica(req.connectPeer!, frame);
    return wrapFrame(req, result);
  }

  @Post('services/:id/forward')
  @HttpCode(200)
  @ApiOperation({ summary: 'Forward an authenticated L7 HTTP request to a hosted healthy replica' })
  async forwardServiceRequest(
    @Req() req: PeerRequest,
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const frame = unwrapFrame(
      req,
      body,
      z.object({
        path: z.string().min(1).max(512).default('/health'),
        method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']).default('GET'),
        body: z.unknown().optional(),
        headers: z.record(z.string(), z.string()).optional(),
      }),
    );
    const result = await this.serviceReplication.handlePeerForwardRequest(req.connectPeer!, id, frame);
    return wrapFrame(req, result);
  }

  @Post('migrations/receive')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive encrypted Docker image chunks and verify a trusted peer migration' })
  async receiveMigration(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const frame = unwrapFrame(
      req,
      body,
      z.object({ migrationId: z.string().uuid(), strategy: z.string().min(1).max(64), container: containerTransferSchema.optional() }),
    );
    const result = await this.migrationService.handlePeerMigrationReceive(req.connectPeer!, frame);
    return wrapFrame(req, result);
  }
}
