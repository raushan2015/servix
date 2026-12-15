// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmMediaSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/media — put an ISO in the CD drive, or eject. */
@Injectable()
export class SetVmMediaCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmMediaSchema>): Promise<{ live: boolean }> {
    return this.host.run<{ live: boolean }>(
      'vm.media',
      input.name,
      input.isoPath
        ? `Inserted ${input.isoPath.split('/').pop()} into the CD drive of VM ${input.name}`
        : `Ejected the CD of VM ${input.name}`,
      '/v1/vms/media',
      input,
      90_000,
    );
  }
}
