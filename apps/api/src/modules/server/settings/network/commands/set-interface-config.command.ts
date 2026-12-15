// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { interfaceConfigSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/config — save and apply IP settings (rolled back unless confirmed). */
@Injectable()
export class SetInterfaceConfigCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof interfaceConfigSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('network.config', input.name, `Changed the IP configuration of ${input.name} (${input.ipv4.method === 'static' ? input.ipv4.addresses.join(', ') : input.ipv4.method.toUpperCase()})`, '/v1/network/config', input, 180_000);
  }
}
