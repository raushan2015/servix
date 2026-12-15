// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetDiagResult } from '@servix/types';
import type { netDiagSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/diagnose — ping, traceroute, DNS lookup, port, interface or speed test from the server. */
@Injectable()
export class RunNetworkDiagnosticCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof netDiagSchema>): Promise<NetDiagResult> {
    return this.host.run<NetDiagResult>('network.diagnose', 'target' in input ? String(input.target) : input.tool, `Ran ${input.tool} diagnostic${'target' in input ? ` for ${String(input.target)}` : ''}`, '/v1/network/diagnose', input, 180_000);
  }
}
