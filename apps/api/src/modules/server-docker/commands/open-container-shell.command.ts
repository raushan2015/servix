// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ContainerDetail } from '@servix/types';
import type { containerShellSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { problem } from '../../../core/errors/problem.js';

/**
 * POST /server/docker/containers/shell — asked before the shell WebSocket opens:
 * it carries the password step-up (a WebSocket cannot answer with "confirm your
 * password") and says early when the container cannot take a shell.
 */
@Injectable()
export class OpenContainerShellCommand {
  constructor(private readonly agent: HostAgentClient) {}

  async execute(input: z.infer<typeof containerShellSchema>): Promise<{ ok: true }> {
    const c = await this.agent.get<ContainerDetail>(`/v1/docker/container?id=${encodeURIComponent(input.id)}`);
    if (c.state !== 'running') throw problem(409, 'NOT_RUNNING', 'Start the container to open a terminal in it');
    return { ok: true };
  }
}
