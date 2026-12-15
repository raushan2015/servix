// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConfigFile } from '@servix/types';
import type { configWriteSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/config-files — save a file under /etc (previous version kept, syntax-checked where possible). */
@Injectable()
export class WriteConfigFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof configWriteSchema>): Promise<ConfigFile> {
    return this.host.run<ConfigFile>('config.write', input.path, `Edited ${input.path}`, '/v1/config-files/write', input, 60_000);
  }
}
