// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/repair — filesystem check that fixes errors (unmounted partitions). */
@Injectable()
export class RepairFilesystemCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storageDeviceSchema>): Promise<ExecResult> {
    return this.host.run<ExecResult>('storage.repair', input.device, `Repaired ${input.device}`, '/v1/storage/check', { ...input, repair: true }, 660_000);
  }
}
