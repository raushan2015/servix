// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { utf8Schema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/locale/utf8 — UTF-8 on or off for the system locale. */
@Injectable()
export class SetUtf8Command {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof utf8Schema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.locale.utf8', 'utf-8', `${input.on ? 'Enabled' : 'Disabled'} UTF-8 encoding`, '/v1/locale/utf8', input, 900_000);
  }
}
