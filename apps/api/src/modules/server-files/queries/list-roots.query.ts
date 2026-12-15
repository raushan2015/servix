// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileRoot } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/files/roots — the folders the file manager may reach. */
@Injectable()
export class ListRootsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  async run(): Promise<FileRoot[]> {
    return this.agent.get<FileRoot[]>(`/v1/files/roots`);
  }
}
