// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  ContainerItem,
  DockerSummary,
  FileEntry,
  HostActivityItem,
  HostHistory,
  HostOverview,
  ServiceItem,
  ServicesOverview,
  SystemEventItem,
  SystemResources,
  SystemsOverview,
  VmItem,
  VmSummary,
} from '@servix/types';
import type { Request, Response } from 'express';
import {
  acceptConnectionRequestSchema,
  createConnectionRequestSchema,
  createPermissionRequestSchema,
  createRemoteStreamTicketSchema,
  decidePermissionRequestSchema,
  dispatchRemoteOperationSchema,
  probePeerSchema,
  remoteCapabilityQuerySchema,
  updateConnectIdentitySchema,
  updateConnectPeerSchema,
  type AcceptConnectionRequestInput,
  type CreateConnectionRequestInput,
  type CreatePermissionRequestInput,
  type CreateRemoteStreamTicketInput,
  type DecidePermissionRequestInput,
  type DispatchRemoteOperationInput,
  type ProbePeerInput,
  type RemoteCapabilityQueryInput,
  type UpdateConnectIdentityInput,
  type UpdateConnectPeerInput,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { AcceptRequestCommand } from './commands/accept-request.command.js';
import { CancelPermissionRequestCommand } from './commands/cancel-permission-request.command.js';
import { CancelRequestCommand } from './commands/cancel-request.command.js';
import { CreateConnectionRequestCommand } from './commands/create-connection-request.command.js';
import { CreatePairingCodeCommand } from './commands/create-pairing-code.command.js';
import { CreatePermissionRequestCommand } from './commands/create-permission-request.command.js';
import { CreateStreamTicketCommand } from './commands/create-stream-ticket.command.js';
import { DecidePermissionRequestCommand } from './commands/decide-permission-request.command.js';
import { DiscoverServersCommand } from './commands/discover-servers.command.js';
import { DispatchRemoteOperationCommand } from './commands/dispatch-remote-operation.command.js';
import { ProbePeerCommand } from './commands/probe-peer.command.js';
import { ReconnectPeerCommand } from './commands/reconnect-peer.command.js';
import { RejectRequestCommand } from './commands/reject-request.command.js';
import { ResetIdentityCommand } from './commands/reset-identity.command.js';
import { RevokePeerCommand } from './commands/revoke-peer.command.js';
import { RotateIdentityCommand } from './commands/rotate-identity.command.js';
import { RotatePeerCredentialsCommand } from './commands/rotate-peer-credentials.command.js';
import { StreamRemoteFileUploadCommand } from './commands/stream-remote-file-upload.command.js';
import { UpdateIdentityCommand } from './commands/update-identity.command.js';
import { UpdatePeerCommand } from './commands/update-peer.command.js';
import { GetIdentityQuery } from './queries/get-identity.query.js';
import { GetPeerQuery } from './queries/get-peer.query.js';
import { ListEventsQuery } from './queries/list-events.query.js';
import { ListOperationsQuery } from './queries/list-operations.query.js';
import { ListPeersQuery } from './queries/list-peers.query.js';
import { ListPermissionRequestsQuery } from './queries/list-permission-requests.query.js';
import { ListRequestsQuery } from './queries/list-requests.query.js';
import { QueryRemoteOperationStatusQuery } from './queries/query-remote-operation-status.query.js';
import { RemoteCapabilityQuery } from './queries/remote-capability.query.js';
import { StreamRemoteFileDownloadQuery } from './queries/stream-remote-file-download.query.js';
import { StreamRemoteVmScreenQuery } from './queries/stream-remote-vm-screen.query.js';

const uuidParam = z.uuid().meta({ example: '0199a0e4-6f1b-7c3e-9d2a-3b5f8e1c4a77' });
const vmNameParam = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/).meta({ example: 'ubuntu-24' });
const opIdParam = z.string().regex(/^[a-z0-9_.]{3,120}$/).meta({ example: 'get.server.docker.containers' });
const eventsQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });
const remoteFileDownloadQuery = z.object({
  path: z.string().min(1).max(4096),
  inline: z.enum(['0', '1']).default('0'),
});
const remoteFileUploadQuery = z.object({
  dir: z.string().min(1).max(4096),
  name: z.string().min(1).max(255),
  overwrite: z.enum(['0', '1']).default('0'),
});

export type RemoteCapabilityResponse =
  | HostOverview
  | HostHistory
  | HostActivityItem[]
  | DockerSummary
  | ContainerItem[]
  | VmSummary
  | VmItem[]
  | ServicesOverview
  | SystemsOverview
  | ServiceItem[]
  | SystemResources
  | SystemEventItem[]
  | { id: string; severity: string; title: string; createdAt: string }[];

@ApiTags('Servix Connect')
@Controller('connect')
export class ConnectController {
  constructor(
    private readonly identityQ: GetIdentityQuery,
    private readonly updateIdentityCmd: UpdateIdentityCommand,
    private readonly rotateIdentityCmd: RotateIdentityCommand,
    private readonly resetIdentityCmd: ResetIdentityCommand,
    private readonly createPairingCodeCmd: CreatePairingCodeCommand,
    private readonly discoverCmd: DiscoverServersCommand,
    private readonly probeCmd: ProbePeerCommand,
    private readonly createReqCmd: CreateConnectionRequestCommand,
    private readonly listReqsQ: ListRequestsQuery,
    private readonly cancelReqCmd: CancelRequestCommand,
    private readonly acceptReqCmd: AcceptRequestCommand,
    private readonly rejectReqCmd: RejectRequestCommand,
    private readonly listPeersQ: ListPeersQuery,
    private readonly getPeerQ: GetPeerQuery,
    private readonly updatePeerCmd: UpdatePeerCommand,
    private readonly revokePeerCmd: RevokePeerCommand,
    private readonly reconnectPeerCmd: ReconnectPeerCommand,
    private readonly rotatePeerCmd: RotatePeerCredentialsCommand,
    private readonly listEventsQ: ListEventsQuery,
    private readonly remoteCapabilityQ: RemoteCapabilityQuery,
    private readonly listPermReqsQ: ListPermissionRequestsQuery,
    private readonly createPermReqCmd: CreatePermissionRequestCommand,
    private readonly cancelPermReqCmd: CancelPermissionRequestCommand,
    private readonly decidePermReqCmd: DecidePermissionRequestCommand,
    private readonly dispatchOpCmd: DispatchRemoteOperationCommand,
    private readonly opStatusQ: QueryRemoteOperationStatusQuery,
    private readonly listOpsQ: ListOperationsQuery,
    private readonly streamTicketCmd: CreateStreamTicketCommand,
    private readonly streamFileDownloadQ: StreamRemoteFileDownloadQuery,
    private readonly streamFileUploadCmd: StreamRemoteFileUploadCommand,
    private readonly streamVmScreenQ: StreamRemoteVmScreenQuery,
  ) {}

  @ApiOperation({ summary: 'Get this Servix installation identity and Servix Connect settings' })
  @Get('identity')
  @RequirePermission('connect:read')
  getIdentity() {
    return this.identityQ.run();
  }

  @ApiOperation({ summary: 'Update local installation display name, role label, and discovery settings' })
  @Patch('identity')
  @RequirePermission('connect:manage')
  updateIdentity(@Body(zod(updateConnectIdentitySchema)) body: UpdateConnectIdentityInput) {
    return this.updateIdentityCmd.execute(body);
  }

  @ApiOperation({ summary: 'Rotate local installation cryptographic identity keys' })
  @Post('identity/rotate')
  @HttpCode(200)
  @RequirePermission('connect:manage')
  @RequireStepUp()
  rotateIdentity() {
    return this.rotateIdentityCmd.execute();
  }

  @ApiOperation({ summary: 'Reset installation identity (for cloned VMs or restored backups)' })
  @Post('identity/reset')
  @HttpCode(200)
  @RequirePermission('connect:manage')
  @RequireStepUp()
  resetIdentity() {
    return this.resetIdentityCmd.execute();
  }

  @ApiOperation({ summary: 'Create a short-lived out-of-band pairing code' })
  @Post('pairing-code')
  @HttpCode(201)
  @RequirePermission('connect:approve')
  createPairingCode() {
    return this.createPairingCodeCmd.execute();
  }

  @ApiOperation({ summary: 'Discover Servix installations on the local network via mDNS' })
  @Post('discover')
  @HttpCode(200)
  @RequirePermission('connect:read')
  discover() {
    return this.discoverCmd.execute();
  }

  @ApiOperation({ summary: 'Probe a remote Servix server and cryptographically verify its identity' })
  @Post('probe')
  @HttpCode(200)
  @RequirePermission('connect:request')
  probe(@Body(zod(probePeerSchema)) body: ProbePeerInput) {
    return this.probeCmd.execute(body);
  }

  @ApiOperation({ summary: 'List outgoing and incoming Servix Connect pairing requests' })
  @Get('requests')
  @RequirePermission('connect:read')
  listRequests() {
    return this.listReqsQ.run();
  }

  @ApiOperation({ summary: 'Initiate a Servix Connect connection request to another server' })
  @Post('requests')
  @HttpCode(201)
  @RequirePermission('connect:request')
  createRequest(@Body(zod(createConnectionRequestSchema)) body: CreateConnectionRequestInput) {
    return this.createReqCmd.execute(body);
  }

  @ApiOperation({ summary: 'Cancel an outgoing Servix Connect request' })
  @Post('requests/:id/cancel')
  @HttpCode(200)
  @RequirePermission('connect:request')
  cancelRequest(@Param('id', zod(uuidParam)) id: string) {
    return this.cancelReqCmd.execute(id);
  }

  @ApiOperation({ summary: 'Accept an incoming Servix Connect request' })
  @Post('requests/:id/accept')
  @HttpCode(200)
  @RequirePermission('connect:approve')
  acceptRequest(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(acceptConnectionRequestSchema)) body: AcceptConnectionRequestInput,
  ) {
    return this.acceptReqCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Reject an incoming Servix Connect request' })
  @Post('requests/:id/reject')
  @HttpCode(200)
  @RequirePermission('connect:approve')
  rejectRequest(@Param('id', zod(uuidParam)) id: string) {
    return this.rejectReqCmd.execute(id);
  }

  @ApiOperation({ summary: 'List connected and revoked peer servers' })
  @Get('peers')
  @RequirePermission('server:read')
  listPeers() {
    return this.listPeersQ.run();
  }

  @ApiOperation({ summary: 'Get details for a connected peer server' })
  @Get('peers/:id')
  @RequirePermission('connect:read')
  getPeer(@Param('id', zod(uuidParam)) id: string) {
    return this.getPeerQ.run(id);
  }

  @ApiOperation({ summary: 'Update peer display label, role label, or inbound permissions' })
  @Patch('peers/:id')
  @RequirePermission('connect:manage')
  updatePeer(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(updateConnectPeerSchema)) body: UpdateConnectPeerInput,
  ) {
    return this.updatePeerCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Check health and reconnect to a trusted peer server' })
  @Post('peers/:id/reconnect')
  @HttpCode(200)
  @RequirePermission('connect:read')
  reconnectPeer(@Param('id', zod(uuidParam)) id: string) {
    return this.reconnectPeerCmd.execute(id);
  }

  @ApiOperation({ summary: 'Rotate shared machine credentials with a connected peer server' })
  @Post('peers/:id/rotate-credentials')
  @HttpCode(200)
  @RequirePermission('connect:manage')
  @RequireStepUp()
  rotatePeerCredentials(@Param('id', zod(uuidParam)) id: string) {
    return this.rotatePeerCmd.execute(id);
  }

  @ApiOperation({ summary: 'Immediately revoke trust for a connected peer server' })
  @Post('peers/:id/revoke')
  @HttpCode(200)
  @RequirePermission('connect:manage')
  @RequireStepUp()
  revokePeer(@Param('id', zod(uuidParam)) id: string) {
    return this.revokePeerCmd.execute(id);
  }

  @ApiOperation({ summary: 'List Servix Connect connection lifecycle history events' })
  @Get('events')
  @RequirePermission('connect:read')
  listEvents(@Query(zod(eventsQuery)) q: { limit: number }) {
    return this.listEventsQ.run(q.limit);
  }

  @ApiOperation({ summary: 'Fetch an explicitly authorized read-only monitoring payload from a connected peer' })
  @Get('peers/:id/remote')
  @RequirePermission('server:read')
  remoteCapability(
    @Param('id', zod(uuidParam)) id: string,
    @Query(zod(remoteCapabilityQuerySchema)) q: RemoteCapabilityQueryInput,
  ): Promise<RemoteCapabilityResponse> {
    return this.remoteCapabilityQ.run(id, q) as Promise<RemoteCapabilityResponse>;
  }

  @ApiOperation({ summary: 'List outgoing and incoming Servix Connect permission upgrade requests' })
  @Get('permission-requests')
  @RequirePermission('connect:read')
  listPermissionRequests() {
    return this.listPermReqsQ.run();
  }

  @ApiOperation({ summary: 'Request additional permissions or full administration on a connected server' })
  @Post('peers/:id/permission-requests')
  @HttpCode(201)
  @RequirePermission('connect:request')
  createPermissionRequest(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(createPermissionRequestSchema)) body: CreatePermissionRequestInput,
  ) {
    return this.createPermReqCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Cancel an outgoing permission upgrade request' })
  @Post('permission-requests/:id/cancel')
  @HttpCode(200)
  @RequirePermission('connect:request')
  cancelPermissionRequest(@Param('id', zod(uuidParam)) id: string) {
    return this.cancelPermReqCmd.execute(id);
  }

  @ApiOperation({ summary: 'Approve, partially approve, or reject an incoming permission upgrade request' })
  @Post('permission-requests/:id/decide')
  @HttpCode(200)
  @RequirePermission('connect:approve')
  @RequireStepUp()
  decidePermissionRequest(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(decidePermissionRequestSchema)) body: DecidePermissionRequestInput,
  ) {
    return this.decidePermReqCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Execute an allowlisted remote operation on a connected server' })
  @Post('peers/:id/operations/:operationId')
  @HttpCode(200)
  @RequirePermission('server:read')
  dispatchRemoteOperation(
    @Param('id', zod(uuidParam)) id: string,
    @Param('operationId', zod(opIdParam)) operationId: string,
    @Body(zod(dispatchRemoteOperationSchema)) body: DispatchRemoteOperationInput,
  ) {
    return this.dispatchOpCmd.execute(id, operationId, body);
  }

  @ApiOperation({ summary: 'Query destination execution status of a tracked remote operation' })
  @Get('peers/:id/operations/:opId/status')
  @RequirePermission('server:read')
  remoteOperationStatus(
    @Param('id', zod(uuidParam)) id: string,
    @Param('opId', zod(uuidParam)) opId: string,
  ) {
    return this.opStatusQ.run(id, opId);
  }

  @ApiOperation({ summary: 'List remote operation audit and idempotency ledger records' })
  @Get('operations')
  @RequirePermission('connect:read')
  listOperations(@Query(zod(eventsQuery)) q: { limit: number }) {
    return this.listOpsQ.run(q.limit);
  }

  @ApiOperation({ summary: 'Issue a one-time encrypted stream ticket for terminal, container shell, or VM console' })
  @Post('peers/:id/stream-ticket')
  @HttpCode(200)
  @RequirePermission('server:manage')
  issueStreamTicket(
    @Param('id', zod(uuidParam)) id: string,
    @Body(zod(createRemoteStreamTicketSchema)) body: CreateRemoteStreamTicketInput,
  ) {
    return this.streamTicketCmd.execute(id, body);
  }

  @ApiOperation({ summary: 'Stream a file download from a connected peer over encrypted peer transport' })
  @ApiOkResponse({ description: 'Streamed remote file content', content: { '*/*': { schema: { type: 'string', format: 'binary' } } } })
  @Get('peers/:id/files/download')
  @RequirePermission('server:read')
  downloadRemoteFile(
    @Param('id', zod(uuidParam)) id: string,
    @Query(zod(remoteFileDownloadQuery)) q: { path: string; inline: '0' | '1' },
    @Res() res: Response,
  ): Promise<void> {
    return this.streamFileDownloadQ.run(id, q.path, q.inline === '1', res);
  }

  @ApiOperation({ summary: 'Stream a file upload to a connected peer over encrypted peer transport' })
  @Put('peers/:id/files/upload')
  @RequirePermission('server:manage')
  uploadRemoteFile(
    @Param('id', zod(uuidParam)) id: string,
    @Query(zod(remoteFileUploadQuery)) q: { dir: string; name: string; overwrite: '0' | '1' },
    @Req() req: Request,
  ): Promise<FileEntry> {
    return this.streamFileUploadCmd.execute(id, q.dir, q.name, q.overwrite === '1', req);
  }

  @ApiOperation({ summary: 'Stream a VM live screenshot PNG from a connected peer' })
  @ApiOkResponse({ description: 'VM PNG screenshot', content: { 'image/png': { schema: { type: 'string', format: 'binary' } } } })
  @Get('peers/:id/vms/:name/screen')
  @RequirePermission('server:manage')
  streamRemoteVmScreen(
    @Param('id', zod(uuidParam)) id: string,
    @Param('name', zod(vmNameParam)) name: string,
    @Res() res: Response,
  ): Promise<void> {
    return this.streamVmScreenQ.run(id, name, res);
  }
}
