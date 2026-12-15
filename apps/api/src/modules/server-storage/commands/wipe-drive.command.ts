// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { storageDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/wipe — erase all partition tables and signatures on a drive. */
@Injectable()
export class WipeDriveCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof storageDiskSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.wipe', input.disk, `Wiped ${input.disk}`, '/v1/storage/wipe', input, 180_000);
  }
}
