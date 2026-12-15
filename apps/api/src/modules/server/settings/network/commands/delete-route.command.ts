// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { deleteRouteSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/route/delete — delete a route (rolled back unless confirmed). */
@Injectable()
export class DeleteRouteCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof deleteRouteSchema>): Promise<NetPending> {
    return this.host.run<NetPending>('network.route.delete', input.destination, `Deleted route ${input.destination} on ${input.dev}`, '/v1/network/route/delete', input, 180_000);
  }
}
