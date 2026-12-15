// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { swappinessSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/swap/swappiness — how readily the kernel swaps, now and after a restart. */
@Injectable()
export class SetSwappinessCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof swappinessSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('storage.swap.swappiness', 'vm.swappiness', `Set swappiness to ${input.value}`, '/v1/storage/swap/swappiness', input, 30_000);
  }
}
