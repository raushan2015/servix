// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { BootOrder } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/boot/order — UEFI boot entries in firmware order. */
@Injectable()
export class BootOrderQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<BootOrder> {
    return this.agent.get<BootOrder>('/v1/boot/order', 30_000);
  }
}
