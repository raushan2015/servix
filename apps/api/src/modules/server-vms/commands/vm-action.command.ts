// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { vmActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

const VERB: Record<string, string> = {
  start: 'Started',
  shutdown: 'Shut down',
  reboot: 'Rebooted',
  suspend: 'Paused',
  resume: 'Resumed',
  'autostart-on': 'Enabled autostart for',
  'autostart-off': 'Disabled autostart for',
};

/** POST /server/vms/action — start/shutdown/reboot/suspend/resume/autostart. */
@Injectable()
export class VmActionCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof vmActionSchema>): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>(
      `vm.${input.action}`,
      input.name,
      `${VERB[input.action]} VM ${input.name}`,
      '/v1/vms/action',
      input,
      180_000,
    );
  }
}
