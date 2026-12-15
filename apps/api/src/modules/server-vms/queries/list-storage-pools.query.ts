// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StoragePool } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/vms/pools — libvirt storage pools. */
@Injectable()
export class ListStoragePoolsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<StoragePool[]> {
    return this.agent.get<StoragePool[]>(`/v1/vms/pools`);
  }
}
