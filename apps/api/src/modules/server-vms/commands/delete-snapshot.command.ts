// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { snapshotSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/snapshots/delete — delete a snapshot. */
@Injectable()
export class DeleteSnapshotCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof snapshotSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.snapshot.delete',
      input.name,
      `Deleted snapshot ${input.snapshot} of VM ${input.name}`,
      '/v1/vms/snapshots/delete',
      input,
      600_000,
    );
  }
}
