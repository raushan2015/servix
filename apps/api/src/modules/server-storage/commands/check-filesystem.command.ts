// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ExecResult } from '@servix/types';
import type { storageDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/check — read-only filesystem check of an unmounted partition. */
@Injectable()
export class CheckFilesystemCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storageDeviceSchema>): Promise<ExecResult> {
    return this.host.run<ExecResult>('storage.check', input.device, `Checked ${input.device}`, '/v1/storage/check', { ...input, repair: false }, 660_000);
  }
}
