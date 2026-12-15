// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { UpsDeviceConfig } from '@servix/types';
import type { upsSaveDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

@Injectable()
export class SaveUpsCommand {
  constructor(private readonly host: HostActions) {}

  remove(id: string) {
    return this.host.run<{ success: boolean }>(
      'ups.remove',
      id,
      'Removed saved UPS connection',
      '/v1/ups/remove',
      {
        id,
      },
    );
  }

  execute(input: z.infer<typeof upsSaveDeviceSchema>): Promise<UpsDeviceConfig> {
    return this.host.run<UpsDeviceConfig>(
      'ups.save',
      input.id ?? input.name,
      `${input.id ? 'Updated' : 'Added'} UPS device ${input.name} (${input.upsName})`,
      '/v1/ups/save',
      input,
      30_000,
    );
  }
}
