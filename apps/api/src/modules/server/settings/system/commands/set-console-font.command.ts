// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { consoleFontSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/locale/font — console font. */
@Injectable()
export class SetConsoleFontCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof consoleFontSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.font', input.font || 'default', `Set the console font to ${input.font || 'the default'}`, '/v1/locale/font', input, 60_000);
  }
}
