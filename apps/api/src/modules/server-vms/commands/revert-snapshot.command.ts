// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { snapshotSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/snapshots/revert — roll a VM back to a snapshot. */
@Injectable()
export class RevertSnapshotCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof snapshotSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.snapshot.revert',
      input.name,
      `Reverted VM ${input.name} to snapshot ${input.snapshot}`,
      '/v1/vms/snapshots/revert',
      input,
      600_000,
    );
  }
}
