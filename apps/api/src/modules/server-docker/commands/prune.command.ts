// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { PruneKind, PruneResult } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const WHAT: Record<PruneKind, string> = { containers: 'stopped containers', images: 'unused images', volumes: 'unused volumes', networks: 'unused networks', cache: 'the build cache' };

/** POST /server/docker/prune — delete what nothing uses. Step-up required. */
@Injectable()
export class PruneCommand {
  constructor(private readonly host: HostActions) {}

  async execute(kind: PruneKind): Promise<PruneResult> {
    const r = await this.host.agent.post<PruneResult>('/v1/docker/prune', { kind }, 10 * 60_000);
    this.host.record('docker.prune', kind, `Cleaned up ${WHAT[kind]} (${r.removed} removed)`);
    return r;
  }
}
