// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { promptSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/prompt — show or hide the hostname in shell prompts. */
@Injectable()
export class SetPromptCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof promptSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.prompt', 'prompt', `${input.show ? 'Showed' : 'Hid'} the hostname in the terminal prompt`, '/v1/system/prompt', input, 60_000);
  }
}
