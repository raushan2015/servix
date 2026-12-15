// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { localeSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/system/locale — LANG / LANGUAGE / LC_ALL (generated when missing). */
@Injectable()
export class SetLocaleCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof localeSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('system.locale', input.lang ?? input.language ?? 'locale', `Changed the system locale${input.lang ? ` to ${input.lang}` : ''}${input.language ? `, language ${input.language}` : ''}`, '/v1/locale', input, 900_000);
  }
}
