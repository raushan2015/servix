// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { formatStorageSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/format — new filesystem on a partition, or a whole drive (GPT + one partition). */
@Injectable()
export class FormatStorageCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof formatStorageSchema>): Promise<{ device: string }> {
    return this.host.run<{ device: string }>('storage.format', input.device, `Formatted ${input.device} as ${input.fsType}${input.label ? ` (${input.label})` : ''}`, '/v1/storage/format', input, 660_000);
  }
}
