// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootOrder } from '@servix/types';
import type { bootOrderSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/boot/order — UEFI boot order. */
@Injectable()
export class SetBootOrderCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof bootOrderSchema>): Promise<BootOrder> {
    return this.host.run<BootOrder>('boot.order', 'uefi', `Changed the UEFI boot order to ${input.order.join(', ')}`, '/v1/boot/order', input, 60_000);
  }
}
