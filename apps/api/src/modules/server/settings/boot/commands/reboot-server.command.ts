// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { rebootSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/reboot — reboot (normally, into firmware setup, recovery, or one entry once). */
@Injectable()
export class RebootServerCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof rebootSchema>): Promise<{ ok: true; rebootingIn: number }> {
    return this.host.run<{ ok: true; rebootingIn: number }>('boot.reboot', input.mode, input.mode === 'normal' ? 'Rebooted the server' : input.mode === 'firmware' ? 'Rebooted into firmware setup' : input.mode === 'recovery' ? 'Rebooted into recovery mode' : `Rebooted once into ${input.entryId?.split('>').pop()}`, '/v1/boot/reboot', input, 60_000);
  }
}
