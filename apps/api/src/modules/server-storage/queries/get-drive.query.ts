// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StorageDriveDetail } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /server/storage/drives/:name — one drive with its SMART report. */
@Injectable()
export class GetDriveQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(name: string, fresh = false): Promise<StorageDriveDetail> {
    return this.agent.get<StorageDriveDetail>(`/v1/storage/drive?name=${encodeURIComponent(name)}${fresh ? '&fresh=1' : ''}`, 60_000);
  }
}
