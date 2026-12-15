// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ExecResult } from '@servix/types';
import type { z } from 'zod';
import type { execSchema } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/containers/exec — one shell command inside a container. Step-up required. */
@Injectable()
export class ExecInContainerCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof execSchema>): Promise<ExecResult> {
    return this.host.run<ExecResult>('container.exec', input.name ?? input.id.slice(0, 12), `Ran "${input.command.slice(0, 80)}" in ${input.name ?? input.id.slice(0, 12)}`, '/v1/docker/container/exec', input, 40_000);
  }
}
