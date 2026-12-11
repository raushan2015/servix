import { Body, Controller, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createComputeReservationSchema,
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

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const sealedBodySchema = z.object({ sealed: z.string().min(16).max(65536) });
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
    if (!ctx.peer.inboundPermissions.includes('compute:diagnostics:run')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized for compute:diagnostics:run');
    }
    const frame = unwrapFrame(req, body, renewComputeReservationSchema);
    const result = await this.renewReservationCmd.execute(id, frame);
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
    if (!ctx.peer.inboundPermissions.includes('compute:diagnostics:run')) {
      throw problem(403, 'PEER_SCOPE_DENIED', 'Peer is not authorized for compute:diagnostics:run');
    }
    unwrapFrame(req, body, z.object({}));
    const result = await this.releaseReservationCmd.execute(id);
    return wrapFrame(req, result);
  }
}
