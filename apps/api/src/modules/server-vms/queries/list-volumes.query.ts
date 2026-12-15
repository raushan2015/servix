// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/volumes — every volume (disks to import). */
@Injectable()
export class ListVolumesQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<
    { pool: string; name: string; path: string; capacity: number; allocation: number }[]
  > {
    return this.agent.get<
      { pool: string; name: string; path: string; capacity: number; allocation: number }[]
    >(`/v1/vms/volumes`);
  }
}
