// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootloaderConfig } from '@servix/types';
import type { bootloaderContentSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/bootloader/content — replace the bootloader configuration file (Edit Configuration). */
@Injectable()
export class WriteBootloaderConfigCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof bootloaderContentSchema>): Promise<BootloaderConfig> {
    return this.host.run<BootloaderConfig>('boot.bootloader.edit', 'bootloader', 'Edited the bootloader configuration', '/v1/boot/bootloader/content', input, 300_000);
  }
}
