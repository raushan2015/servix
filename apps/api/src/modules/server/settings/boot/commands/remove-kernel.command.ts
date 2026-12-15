// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { kernelRemoveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/kernels/remove — remove an installed (not running) kernel. */
@Injectable()
export class RemoveKernelCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof kernelRemoveSchema>): Promise<{ output: string }> {
    return this.host.run<{ output: string }>('boot.kernel.remove', input.version, `Removed kernel ${input.version}`, '/v1/boot/kernels/remove', input, 1_200_000);
  }
}
