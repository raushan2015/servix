// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { MacStatus } from '@servix/types';
import type { apparmorModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/security/apparmor/profile — AppArmor profile mode (enforce, complain, disabled). */
@Injectable()
export class SetApparmorProfileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof apparmorModeSchema>): Promise<MacStatus> {
    return this.host.run<MacStatus>('apparmor.profile', input.name, `AppArmor profile ${input.name}: ${input.mode}`, '/v1/security/apparmor/profile', input, 90_000);
  }
}
