// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { linkStateSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/link — enable or disable an interface. */
@Injectable()
export class SetLinkStateCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof linkStateSchema>): Promise<NetPending | { ok: true }> {
    return this.host.run<NetPending | { ok: true }>('network.link', input.name, `${input.up ? 'Enabled' : 'Disabled'} ${input.name}`, '/v1/network/link', input, 90_000);
  }
}
