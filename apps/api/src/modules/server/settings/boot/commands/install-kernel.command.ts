// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { kernelInstallSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/kernels/install — install a kernel with the host's package manager. */
@Injectable()
export class InstallKernelCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof kernelInstallSchema>): Promise<{ output: string }> {
    return this.host.run<{ output: string }>('boot.kernel.install', input.package, `Installed kernel package ${input.package}`, '/v1/boot/kernels/install', input, 1_800_000);
  }
}
