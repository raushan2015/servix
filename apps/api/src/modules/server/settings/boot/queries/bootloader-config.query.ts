// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootloaderConfig } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/bootloader — GRUB / systemd-boot / syslinux configuration and menu entries. */
@Injectable()
export class BootloaderConfigQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<BootloaderConfig> {
    return this.agent.get<BootloaderConfig>('/v1/boot/bootloader', 30_000);
  }
}
