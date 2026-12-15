// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ExecResult } from '@servix/types';
import type { smartTestSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/smart-test — start a SMART self-test (runs on the drive in the background). */
@Injectable()
export class SmartSelfTestCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof smartTestSchema>): Promise<ExecResult> {
    return this.host.run<ExecResult>('storage.smart_test', input.disk, `Started a ${input.kind} SMART self-test on ${input.disk}`, '/v1/storage/smart-test', input, 60_000);
  }
}
