// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LogSource } from '@servix/types';
import type { logCustomPathSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/logs/custom — watch another log file (Custom Logs). */
@Injectable()
export class AddLogFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof logCustomPathSchema>): Promise<LogSource> {
    return this.host.run<LogSource>('logs.custom.add', input.path, `Added custom log ${input.path}`, '/v1/logs/custom', input, 30_000);
  }
}
