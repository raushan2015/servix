// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { kernelModuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/modules — load or unload a kernel module. */
@Injectable()
export class KernelModuleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof kernelModuleSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('boot.module', input.name, `${input.action === 'load' ? 'Loaded' : 'Unloaded'} kernel module ${input.name}`, '/v1/boot/modules', input, 60_000);
  }
}
