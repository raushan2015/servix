// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ConfigFile } from '@servix/types';
import type { configPathQuery } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/config-files/restore — bring back the version before the last save. */
@Injectable()
export class RestoreConfigFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof configPathQuery>): Promise<ConfigFile> {
    return this.host.run<ConfigFile>('config.restore', input.path, `Restored the previous version of ${input.path}`, '/v1/config-files/restore', input, 60_000);
  }
}
