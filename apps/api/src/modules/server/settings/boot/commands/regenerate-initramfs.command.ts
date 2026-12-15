// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/initramfs — rebuild the initramfs of every installed kernel. */
@Injectable()
export class RegenerateInitramfsCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ output: string }> {
    return this.host.run<{ output: string }>('boot.initramfs', 'initramfs', 'Regenerated initramfs images', '/v1/boot/initramfs', {}, 1_200_000);
  }
}
