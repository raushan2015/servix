// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpsGlobalSettings } from '@servix/types';
import type { upsGlobalSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

@Injectable()
export class SaveUpsGlobalCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof upsGlobalSettingsSchema>): Promise<UpsGlobalSettings> {
    return this.host.run<UpsGlobalSettings>(
      'ups.global_settings',
      'nut',
      `Updated UPS monitoring settings (${input.host}:${input.port})`,
      '/v1/ups/global',
      input,
      30_000,
    );
  }
}
