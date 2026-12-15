// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { NetPending } from '@servix/types';
import type { addGroupSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/network/group — build a bridge or bond from ports (rolled back unless confirmed). */
@Injectable()
export class AddGroupCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof addGroupSchema>): Promise<NetPending> {
    const what = input.kind === 'bridge' ? `bridge ${input.name}` : `bond ${input.name} (${input.mode ?? 'active-backup'})`;
    return this.host.run<NetPending>(`network.${input.kind}.add`, input.name, `Added ${what}${input.ports.length ? ` with ${input.ports.join(', ')}` : ''}`, '/v1/network/group', input, 240_000);
  }
}
