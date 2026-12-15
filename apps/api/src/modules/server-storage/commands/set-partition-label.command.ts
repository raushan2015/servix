// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { partitionLabelSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/label — rename a filesystem label. */
@Injectable()
export class SetPartitionLabelCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof partitionLabelSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.label', input.device, `Renamed ${input.device} to "${input.label}"`, '/v1/storage/label', input, 60_000);
  }
}
