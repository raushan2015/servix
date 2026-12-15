// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootloaderConfig } from '@servix/types';
import type { bootloaderSaveSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/bootloader — default boot entry and menu timeout. */
@Injectable()
export class SaveBootloaderCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof bootloaderSaveSchema>): Promise<BootloaderConfig> {
    return this.host.run<BootloaderConfig>('boot.bootloader.save', 'bootloader', input.timeout != null ? `Set boot menu timeout to ${input.timeout} s` : 'Changed the default boot entry', '/v1/boot/bootloader', input, 300_000);
  }
}
