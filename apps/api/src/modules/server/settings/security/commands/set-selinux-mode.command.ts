// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { MacStatus } from '@servix/types';
import type { selinuxModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/selinux — SELinux enforcing or permissive. */
@Injectable()
export class SetSelinuxModeCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof selinuxModeSchema>): Promise<MacStatus> {
    return this.host.run<MacStatus>('selinux.mode', 'selinux', `SELinux: ${input.mode}`, '/v1/security/selinux', input, 60_000);
  }
}
