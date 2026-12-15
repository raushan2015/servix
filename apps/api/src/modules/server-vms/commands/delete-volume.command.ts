// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { deleteVolumeSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/volumes/delete — delete an ISO or disk volume. */
@Injectable()
export class DeleteVolumeCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof deleteVolumeSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.volume.delete',
      input.name,
      `Deleted volume ${input.name} from ${input.pool}`,
      '/v1/vms/volumes/delete',
      input,
      60_000,
    );
  }
}
