// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootloaderConfig } from '@servix/types';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/bootloader/reset — restore the configuration from before Servix changed it. */
@Injectable()
export class ResetBootloaderCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<BootloaderConfig> {
    return this.host.run<BootloaderConfig>('boot.bootloader.reset', 'bootloader', 'Reset the bootloader configuration', '/v1/boot/bootloader/reset', {}, 300_000);
  }
}
