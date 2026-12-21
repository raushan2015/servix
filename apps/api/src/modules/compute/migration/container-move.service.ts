// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ComputeMigration, ConnectIdentity, ConnectPeer } from '@servix/database';
import { can } from '@servix/permissions';
import type { ContainerInfo, ContainerSettingsForMove, ContainerTransfer } from '@servix/validation';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict, problem } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { ConnectIdentityService } from '../../connect/shared/connect-identity.service.js';
import { PeerClientService } from '../../connect/shared/peer-client.service.js';
import { canConsumeRemote } from '../scheduler/shared/remote-consumption.js';
import { containerScopes } from './container-receiver.service.js';

const agentPath = '/v1/compute/migrations/';
const hexId = /^[a-f0-9]{64}$/;

@Injectable()
export class ContainerMoveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identities: ConnectIdentityService,
    private readonly client: PeerClientService,
    private readonly host: HostActions,
  ) {}

  private async send(identity: ConnectIdentity, peer: ConnectPeer, migrationId: string, frame: ContainerTransfer) {
    const { data } = await this.client.callTrustedPeer<{ accepted: boolean; action: string }>({
      identity, peer, method: 'POST', path: '/api/v1/connect/peer/compute/migrations/receive',
      body: { migrationId, strategy: 'restart_relocation', container: frame },
      timeoutMs: frame.action === 'launch' ? 305000 : 45000,
    });
    if (data.accepted !== true || data.action !== frame.action) throw conflict('MOVE_REJECTED', 'Destination did not confirm the container move.');
  }

  private async authorize(identity: ConnectIdentity, peer: ConnectPeer, name?: string) {
    const ctx = currentContext();
    if (!ctx.role || !ctx.userId || ctx.readOnlyKey || ctx.delegatedFromPeerId || ctx.organizationId !== identity.organizationId ||
      !can(ctx.role, 'server:manage', { hostOwner: ctx.hostOwner === true }) ||
      !containerScopes.every(s => peer.outboundPermissions.includes(s))) {
      throw problem(403, 'MOVE_DENIED', 'Moving containers requires local Docker administration and a trusted destination with migration and Docker access.');
    }
    if (name) {
      const policy = await this.prisma.computeContributionPolicy.findUnique({ where: { organizationId: identity.organizationId } });
      if (policy?.criticalServices.includes(name)) throw conflict('PROTECTED', 'Protected apps cannot be moved.');
    }
  }

  async check(identity: ConnectIdentity, peer: ConnectPeer, id: string) {
    if (!hexId.test(id)) throw conflict('INVALID_CONTAINER', 'Select a running container.');
    await this.authorize(identity, peer);
    const info = await this.host.agent.get<ContainerInfo>(agentPath + 'inspect-container?id=' + id);
    await this.authorize(identity, peer, info.name);
    await this.send(identity, peer, randomUUID(), { action: 'check', info });
    return info;
  }

  async abort(row: Pick<ComputeMigration, 'organizationId' | 'peerId' | 'destinationInstallationId' | 'id'>) {
    if (!row.peerId) return false;
    const identity = await this.identities.ensureIdentity(row.organizationId);
    const peer = await this.prisma.connectPeer.findFirstOrThrow({ where: { id: row.peerId, organizationId: row.organizationId,
      peerInstallationId: row.destinationInstallationId, trustStatus: 'trusted' } });
    await this.send(identity, peer, row.id, { action: 'abort' });
    return true;
  }

  async execute(identity: ConnectIdentity, peer: ConnectPeer, row: ComputeMigration) {
    const { id, organizationId, targetId } = row;
    if (!hexId.test(targetId)) throw conflict('INVALID_CONTAINER', 'Select a running container.');
    await this.authorize(identity, peer);
    const { info, settings } = await this.host.agent.get<{ info: ContainerInfo; settings: ContainerSettingsForMove }>(
      agentPath + 'container-settings?id=' + targetId);
    const verify = async () => {
      const cfg = await this.prisma.computeSchedulerConfig.findUniqueOrThrow({ where: { organizationId } });
      if (!cfg.migrationEnabled || !canConsumeRemote(cfg, peer.peerInstallationId, false) || cfg.configRevision !== row.configRevision) {
        throw conflict('POLICY_CHANGED', 'Sharing settings changed during the move.');
      }
      const current = await this.prisma.connectPeer.findFirstOrThrow({ where: {
        id: peer.id, organizationId, peerInstallationId: peer.peerInstallationId, trustStatus: 'trusted',
      } });
      await this.authorize(identity, current, info.name);
    };
    await verify();
    await this.prisma.computeMigration.update({ where: { id, organizationId, state: 'reserving' }, data: { state: 'transferring' } });
    const send = (frame: ContainerTransfer) => this.send(identity, peer, id, frame);
    await send({ action: 'begin', info });
    const stream = await this.host.agent.streamGet(agentPath + 'image?id=' + targetId + '&image=' + info.image);
    let offset = 0;
    let heartbeat = Date.now();
    const hash = createHash('sha256');
    const push = async (chunk: Buffer) => {
      if (Date.now() - heartbeat > 10000) {
        await verify();
        await this.prisma.computeMigration.update({ where: { id, organizationId, state: 'transferring' },
          data: { stateBytesTransferred: BigInt(offset) } });
        heartbeat = Date.now();
      }
      hash.update(chunk);
      await send({ action: 'chunk', offset, data: chunk.toString('base64') });
      offset += chunk.length;
    };
    // Bound memory independently of image size. The sealed JSON frame must fit the peer and agent body limits.
    let chunks: Buffer[] = [];
    let size = 0;
    for await (const part of stream) {
      chunks.push(part);
      size += part.length;
      if (size >= 1024 ** 2) {
        const bytes = Buffer.concat(chunks);
        await push(bytes.subarray(0, 1024 ** 2));
        chunks = [bytes.subarray(1024 ** 2)];
        size -= 1024 ** 2;
      }
    }
    if (size) await push(Buffer.concat(chunks));
    await verify();
    await this.prisma.computeMigration.update({ where: { id, organizationId, state: 'transferring' },
      data: { state: 'verifying_destination', stateBytesTransferred: BigInt(offset) } });
    // Environment values only travel inside the sealed frame, never in the compatibility report, logs or history.
    await send({ action: 'launch', digest: hash.digest('hex'), settings });
    await verify();
    const current = await this.host.agent.get<ContainerInfo>(agentPath + 'inspect-container?id=' + targetId);
    if (JSON.stringify(current) !== JSON.stringify(info)) throw conflict('SOURCE_CHANGED', 'The source container changed.');
    await this.prisma.computeMigration.update({ where: { id, organizationId, state: 'verifying_destination' }, data: { state: 'switching' } });
    await send({ action: 'commit' });
    await this.prisma.computeMigration.update({ where: { id, organizationId, state: 'switching' }, data: { state: 'cleanup_source' } });
    const result = await this.host.run<{ stopped: boolean }>('docker.move.stop', targetId, 'Stop verified move source',
      agentPath + 'stop-container', { id: targetId, info });
    if (!result.stopped) throw conflict('STOP_FAILED', 'Check the original container.');
  }
}
