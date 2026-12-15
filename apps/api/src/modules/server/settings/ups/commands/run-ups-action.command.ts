// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpsActionResult } from '@servix/types';
import type { upsQuickActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

@Injectable()
export class RunUpsActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof upsQuickActionSchema>): Promise<UpsActionResult> {
    return this.host.run<UpsActionResult>(
      'ups.action',
      input.deviceId ?? 'ups',
      `Executed UPS action ${input.action} on ${input.deviceId ?? 'default device'}`,
      '/v1/ups/action',
      input,
      60_000,
    );
  }
}
