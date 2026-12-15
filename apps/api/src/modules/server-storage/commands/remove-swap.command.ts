// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HostTask } from '@servix/types';
import type { removeSwapSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/swap/remove — switch a swap area off for good (background task). */
@Injectable()
export class RemoveSwapCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof removeSwapSchema>): Promise<HostTask> {
    return this.host.run<HostTask>('storage.swap.remove', input.path, `Started removing the swap area ${input.path}`, '/v1/storage/swap/remove', input, 60_000);
  }
}
