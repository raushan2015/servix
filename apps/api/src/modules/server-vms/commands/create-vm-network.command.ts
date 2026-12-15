// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmNetworkSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/vms/networks — NAT network with DHCP. */
@Injectable()
export class CreateVmNetworkCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmNetworkSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      'vm.network.create',
      input.name,
      `Added network ${input.name} (${input.subnet})`,
      '/v1/vms/networks/create',
      input,
      60_000,
    );
  }
}
