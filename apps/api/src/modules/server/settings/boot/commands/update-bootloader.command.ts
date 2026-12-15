// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/bootloader/update — regenerate the boot menu (update-grub). */
@Injectable()
export class UpdateBootloaderCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ output: string }> {
    return this.host.run<{ output: string }>('boot.bootloader.update', 'bootloader', 'Regenerated the boot menu', '/v1/boot/bootloader/update', {}, 300_000);
  }
}
