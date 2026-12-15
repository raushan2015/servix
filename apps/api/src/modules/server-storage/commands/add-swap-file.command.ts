// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { addSwapFileSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/swap/add — make a swap file, switch it on and keep it on after a restart. */
@Injectable()
export class AddSwapFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addSwapFileSchema>): Promise<{ path: string }> {
    const gb = (input.sizeBytes / 1024 ** 3).toFixed(1);
    return this.host.run<{ path: string }>('storage.swap.add', input.path ?? 'swap', `Added a ${gb} GB swap file${input.path ? ` at ${input.path}` : ''}`, '/v1/storage/swap/add', input, 35 * 60_000);
  }
}
