// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FileEntry } from '@servix/types';
import type { Response } from 'express';
import {
  peerCancelRequestSchema,
  peerCapabilityRequestSchema,
  peerChallengeSchema,
  peerHandshakeAcceptSchema,
  peerHandshakeConfirmSchema,
  peerOperationFrameSchema,
  peerPairSchema,
  peerPermissionCancelFrameSchema,
  peerPermissionDecisionFrameSchema,
  peerPermissionPollFrameSchema,
  peerPermissionRequestFrameSchema,
  peerPermissionsSyncFrameSchema,
  peerPollRequestSchema,
  peerRotateCredentialsSchema,
  peerStreamIssueFrameSchema,
  type PeerCancelRequestInput,
  type PeerChallengeInput,
  type PeerHandshakeAcceptInput,
  type PeerHandshakeConfirmInput,
  type PeerPairInput,
  type PeerPollRequestInput,
} from '@servix/validation';
import { z } from 'zod';
import { Public } from '../../core/auth/decorators.js';
import { problem } from '../../core/errors/problem.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { HandlePeerCancelCommand } from './commands/handle-peer-cancel.command.js';
import { HandlePeerCapabilityCommand } from './commands/handle-peer-capability.command.js';
import { HandlePeerChallengeCommand } from './commands/handle-peer-challenge.command.js';
import { HandlePeerFileDownloadCommand, peerFileDownloadFrameSchema } from './commands/handle-peer-file-download.command.js';
import { HandlePeerFileUploadCommand } from './commands/handle-peer-file-upload.command.js';
import { HandlePeerHandshakeAcceptCommand } from './commands/handle-peer-handshake-accept.command.js';
import { HandlePeerHandshakeConfirmCommand } from './commands/handle-peer-handshake-confirm.command.js';
import { HandlePeerOperationStatusCommand } from './commands/handle-peer-operation-status.command.js';
import { HandlePeerOperationCommand } from './commands/handle-peer-operation.command.js';
import { HandlePeerPairCommand } from './commands/handle-peer-pair.command.js';
import { HandlePeerPermissionCancelCommand } from './commands/handle-peer-permission-cancel.command.js';
import { HandlePeerPermissionPollCommand } from './commands/handle-peer-permission-poll.command.js';
import { HandlePeerPermissionRequestCommand } from './commands/handle-peer-permission-request.command.js';
import { HandlePeerPermissionResultCommand } from './commands/handle-peer-permission-result.command.js';
import { HandlePeerPermissionsSyncCommand } from './commands/handle-peer-permissions-sync.command.js';
import { HandlePeerPollCommand } from './commands/handle-peer-poll.command.js';
import { HandlePeerRevokeCommand } from './commands/handle-peer-revoke.command.js';
import { HandlePeerRotateCommand } from './commands/handle-peer-rotate.command.js';
import { HandlePeerStreamIssueCommand } from './commands/handle-peer-stream-issue.command.js';
import { HandlePeerVmScreenCommand, peerVmScreenFrameSchema } from './commands/handle-peer-vm-screen.command.js';
import { GetPeerInfoQuery } from './queries/get-peer-info.query.js';
import { openPeerMessage, sealPeerMessage } from './shared/connect-crypto.js';
import { ConnectIdentityService } from './shared/connect-identity.service.js';
import { PeerAuthGuard, type PeerRequest } from './shared/peer-auth.guard.js';

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const sealedBodySchema = z.object({ sealed: z.string().min(16).max(65536) });
const sealedLargeBodySchema = z.object({ sealed: z.string().min(16).max(3 * 1024 * 1024) });
type SealedBody = z.infer<typeof sealedBodySchema>;

function unwrapPeerFrame<T>(req: PeerRequest, body: SealedBody, schema: z.ZodType<T>): T {
  const ctx = req.connectPeer!;
  const ts = req.header('x-servix-timestamp')?.trim() ?? '';
  const path = req.originalUrl.split('?')[0] ?? req.path;
  const aad = `${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${path}`;
  let plain: string;
  try {
    plain = openPeerMessage(ctx.peerSecret, ctx.nonce, aad, body.sealed);
  } catch {
    throw problem(400, 'PEER_FRAME_INVALID', 'Could not decrypt authenticated peer message');
  }
  const parsed = schema.safeParse(JSON.parse(plain));
  if (!parsed.success) {
    throw problem(400, 'VALIDATION_FAILED', 'Invalid peer request payload');
  }
  return parsed.data;
}

function wrapPeerFrame(req: PeerRequest, payload: unknown): { sealed: string } {
  const ctx = req.connectPeer!;
  const ts = req.header('x-servix-timestamp')?.trim() ?? '';
  const path = req.originalUrl.split('?')[0] ?? req.path;
  const aad = `res:${ctx.peer.peerInstallationId}:${ctx.identity.installationId}:${ts}:${path}`;
  return {
    sealed: sealPeerMessage(ctx.peerSecret, ctx.nonce, aad, JSON.stringify(payload)),
  };
}

/**
 * Machine-to-machine Servix Connect protocol endpoints.
 * Public from user-cookie auth; protected by cryptographic identity challenges,
 * X25519+AES-256-GCM envelopes, and PeerAuthGuard (Ed25519 + HMAC-SHA256 + replay nonces).
 */
@ApiTags('Servix Connect')
@Public()
@Controller('connect/peer')
export class ConnectPeerController {
  constructor(
    private readonly infoQ: GetPeerInfoQuery,
    private readonly challengeCmd: HandlePeerChallengeCommand,
    private readonly pairCmd: HandlePeerPairCommand,
    private readonly pollCmd: HandlePeerPollCommand,
    private readonly cancelCmd: HandlePeerCancelCommand,
    private readonly acceptCmd: HandlePeerHandshakeAcceptCommand,
    private readonly confirmCmd: HandlePeerHandshakeConfirmCommand,
    private readonly rotateCmd: HandlePeerRotateCommand,
    private readonly revokeCmd: HandlePeerRevokeCommand,
    private readonly capabilityCmd: HandlePeerCapabilityCommand,
    private readonly permRequestCmd: HandlePeerPermissionRequestCommand,
    private readonly permCancelCmd: HandlePeerPermissionCancelCommand,
    private readonly permPollCmd: HandlePeerPermissionPollCommand,
    private readonly permResultCmd: HandlePeerPermissionResultCommand,
    private readonly permsSyncCmd: HandlePeerPermissionsSyncCommand,
    private readonly operationCmd: HandlePeerOperationCommand,
    private readonly opStatusCmd: HandlePeerOperationStatusCommand,
    private readonly streamIssueCmd: HandlePeerStreamIssueCommand,
    private readonly peerFileDownloadCmd: HandlePeerFileDownloadCommand,
    private readonly peerFileUploadCmd: HandlePeerFileUploadCommand,
    private readonly peerVmScreenCmd: HandlePeerVmScreenCommand,
    private readonly identityService: ConnectIdentityService,
  ) {}

  @ApiOperation({ summary: 'Get minimal public Servix Connect installation identity metadata' })
  @Get('info')
  info() {
    return this.infoQ.run();
  }

  @ApiOperation({ summary: 'Sign a cryptographic identity verification challenge' })
  @Post('challenge')
  @HttpCode(200)
  challenge(@Body(zod(peerChallengeSchema)) body: PeerChallengeInput) {
    return this.challengeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Receive an encrypted and signed pairing request from another Servix server' })
  @Post('pair')
  @HttpCode(201)
  pair(@Body(zod(peerPairSchema)) body: PeerPairInput) {
    return this.pairCmd.execute(body);
  }

  @ApiOperation({ summary: 'Poll the status of an incoming pairing request using requester signature' })
  @Post('requests/:id/poll')
  @HttpCode(200)
  poll(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(peerPollRequestSchema)) body: PeerPollRequestInput,
  ) {
    return this.pollCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Cancel an incoming pairing request using requester signature' })
  @Post('requests/:id/cancel')
  @HttpCode(200)
  cancel(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(peerCancelRequestSchema)) body: PeerCancelRequestInput,
  ) {
    return this.cancelCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Receive a signed acceptance handshake callback for an outgoing request' })
  @Post('handshake/accept')
  @HttpCode(200)
  handshakeAccept(@Body(zod(peerHandshakeAcceptSchema)) body: PeerHandshakeAcceptInput) {
    return this.acceptCmd.execute(body);
  }

  @ApiOperation({ summary: 'Confirm mutual handshake completion after receiving peer credentials' })
  @Post('handshake/confirm')
  @HttpCode(200)
  handshakeConfirm(@Body(zod(peerHandshakeConfirmSchema)) body: PeerHandshakeConfirmInput) {
    return this.confirmCmd.execute(body);
  }

  @ApiOperation({ summary: 'Authenticated peer heartbeat check' })
  @UseGuards(PeerAuthGuard)
  @Post('heartbeat')
  @HttpCode(200)
  heartbeat(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): { sealed: string } {
    unwrapPeerFrame(req, body, z.object({ timestamp: z.string().optional() }));
    const info = this.identityService.toPeerInfo(req.connectPeer!.identity);
    return wrapPeerFrame(req, {
      installationId: info.installationId,
      fingerprint: info.fingerprint,
      appVersion: info.appVersion,
      protocolVersion: info.protocolVersion,
      capabilities: info.capabilities,
      grantedScopes: req.connectPeer!.peer.inboundPermissions,
    });
  }

  @ApiOperation({ summary: 'Execute an explicitly permitted read-only capability for an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('capability')
  @HttpCode(200)
  async capability(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerCapabilityRequestSchema);
    const result = await this.capabilityCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Rotate shared peer credentials for an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('rotate')
  @HttpCode(200)
  async rotate(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerRotateCredentialsSchema);
    const result = await this.rotateCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Notify this server that an authenticated peer revoked the relationship' })
  @UseGuards(PeerAuthGuard)
  @Post('revoke')
  @HttpCode(200)
  async revoke(@Req() req: PeerRequest, @Body(zod(sealedBodySchema)) body: SealedBody): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, z.object({ reason: z.string().max(200).optional() }));
    const result = await this.revokeCmd.execute(req.connectPeer!, input.reason);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Receive an incoming permission upgrade request from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('permission-requests')
  @HttpCode(201)
  async receivePermissionRequest(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerPermissionRequestFrameSchema);
    const result = await this.permRequestCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Cancel an incoming permission upgrade request from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('permission-requests/cancel')
  @HttpCode(200)
  async cancelPermissionRequest(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerPermissionCancelFrameSchema);
    const result = await this.permCancelCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Poll status of a permission upgrade request from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('permission-requests/poll')
  @HttpCode(200)
  async pollPermissionRequest(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerPermissionPollFrameSchema);
    const result = await this.permPollCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Receive a permission upgrade decision callback from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('permission-requests/result')
  @HttpCode(200)
  async receivePermissionResult(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerPermissionDecisionFrameSchema);
    const result = await this.permResultCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Synchronize updated granted permissions pushed from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('permissions-sync')
  @HttpCode(200)
  async syncPermissions(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerPermissionsSyncFrameSchema);
    const result = await this.permsSyncCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Execute an allowlisted Phase 2 operation under destination RBAC & delegation' })
  @UseGuards(PeerAuthGuard)
  @Post('operation')
  @HttpCode(200)
  async peerOperation(
    @Req() req: PeerRequest,
    @Body(zod(sealedLargeBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerOperationFrameSchema);
    const result = await this.operationCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Query destination execution status of a tracked remote operation' })
  @UseGuards(PeerAuthGuard)
  @Post('operations/status')
  @HttpCode(200)
  async peerOperationStatus(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, z.object({ operationUuid: z.string().uuid() }));
    const result = await this.opStatusCmd.execute(req.connectPeer!, input.operationUuid);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Issue a one-time stream session token for an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Post('stream/issue')
  @HttpCode(200)
  async peerStreamIssue(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
  ): Promise<{ sealed: string }> {
    const input = unwrapPeerFrame(req, body, peerStreamIssueFrameSchema);
    const result = await this.streamIssueCmd.execute(req.connectPeer!, input);
    return wrapPeerFrame(req, result);
  }

  @ApiOperation({ summary: 'Stream an encrypted file download to an authenticated peer' })
  @ApiOkResponse({ description: 'AEAD chunked file stream', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } })
  @UseGuards(PeerAuthGuard)
  @Post('files/download')
  @HttpCode(200)
  async peerFileDownload(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
    @Res() res: Response,
  ): Promise<void> {
    const input = unwrapPeerFrame(req, body, peerFileDownloadFrameSchema);
    await this.peerFileDownloadCmd.execute(req.connectPeer!, input, res);
  }

  @ApiOperation({ summary: 'Receive an encrypted streaming file upload from an authenticated peer' })
  @UseGuards(PeerAuthGuard)
  @Put('files/upload')
  @HttpCode(200)
  async peerFileUpload(@Req() req: PeerRequest): Promise<FileEntry> {
    return this.peerFileUploadCmd.execute(req.connectPeer!, req);
  }

  @ApiOperation({ summary: 'Stream an encrypted VM screenshot to an authenticated peer' })
  @ApiOkResponse({ description: 'AEAD chunked PNG stream', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } })
  @UseGuards(PeerAuthGuard)
  @Post('vms/screen')
  @HttpCode(200)
  async peerVmScreen(
    @Req() req: PeerRequest,
    @Body(zod(sealedBodySchema)) body: SealedBody,
    @Res() res: Response,
  ): Promise<void> {
    const input = unwrapPeerFrame(req, body, peerVmScreenFrameSchema);
    await this.peerVmScreenCmd.execute(req.connectPeer!, input, res);
  }
}
