// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { addRouteSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/route — add a route (rolled back unless confirmed). */
@Injectable()
export class AddRouteCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addRouteSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('network.route.add', input.destination, `Added route ${input.destination}${input.gateway ? ` via ${input.gateway}` : ''} on ${input.dev}${input.persist ? ' (saved)' : ''}`, '/v1/network/route', input, 180_000);
  }
}
