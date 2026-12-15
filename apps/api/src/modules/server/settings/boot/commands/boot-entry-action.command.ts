// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootOrder } from '@servix/types';
import type { bootEntryActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/order/entry — enable, disable or boot-once a UEFI entry. */
@Injectable()
export class BootEntryActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof bootEntryActionSchema>): Promise<BootOrder> {
    return this.host.run<BootOrder>('boot.entry', input.num ?? 'next', `${input.action === 'next' ? 'Set next boot to' : input.action === 'clear-next' ? 'Cleared the one-time boot entry' : `${input.action === 'enable' ? 'Enabled' : 'Disabled'} UEFI entry`} ${input.num ?? ''}`.trim(), '/v1/boot/order/entry', input, 60_000);
  }
}
