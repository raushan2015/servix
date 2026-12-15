// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmNetworkActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const NET_VERB: Record<string, string> = {
  start: 'Started',
  stop: 'Stopped',
  'autostart-on': 'Enabled autostart for',
  'autostart-off': 'Disabled autostart for',
};

/** POST /server/vms/networks/action — start/stop/autostart a network. */
@Injectable()
export class VmNetworkActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmNetworkActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      `vm.network.${input.action}`,
      input.name,
      `${NET_VERB[input.action]} network ${input.name}`,
      '/v1/vms/networks/action',
      input,
      60_000,
    );
  }
}
