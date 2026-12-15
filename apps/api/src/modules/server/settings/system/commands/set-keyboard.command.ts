// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { keyboardSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/locale/keyboard — keyboard layout. */
@Injectable()
export class SetKeyboardCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof keyboardSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.keyboard', input.layout, `Set the keyboard layout to ${input.layout}`, '/v1/locale/keyboard', input, 60_000);
  }
}
