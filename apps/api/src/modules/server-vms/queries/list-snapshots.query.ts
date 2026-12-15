// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { VmSnapshot } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

const q = encodeURIComponent;

/** GET /server/vms/snapshots?name= — snapshots of one VM or all. */
@Injectable()
export class ListSnapshotsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name?: string): Promise<(VmSnapshot & { vm: string })[]> {
    return this.agent.get<(VmSnapshot & { vm: string })[]>(
      `/v1/vms/snapshots${name ? `?name=${q(name)}` : ''}`,
    );
  }
}
