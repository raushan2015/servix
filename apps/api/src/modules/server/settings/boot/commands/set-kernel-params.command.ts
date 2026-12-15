// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootloaderConfig } from '@servix/types';
import type { kernelParamsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/params — kernel boot parameters (all kernels or one). */
@Injectable()
export class SetKernelParamsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof kernelParamsSchema>): Promise<BootloaderConfig> {
    return this.host.run<BootloaderConfig>('boot.params', input.kernel ?? 'all kernels', `Set kernel parameters${input.kernel ? ` for ${input.kernel}` : ''}: ${input.params || '(none)'}`, '/v1/boot/params', input, 300_000);
  }
}
