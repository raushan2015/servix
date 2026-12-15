// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { interfaceNameSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/remove — remove a VLAN, bridge or bond (rolled back unless confirmed). */
@Injectable()
export class RemoveInterfaceCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof interfaceNameSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('network.remove', input.name, `Removed ${input.name}`, '/v1/network/remove', input, 180_000);
  }
}
