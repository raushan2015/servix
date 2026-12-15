// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { StorageOverview } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/storage/rescan — look for new drives, then return the inventory. */
@Injectable()
export class RescanStorageCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<StorageOverview> {
    return this.host.run<StorageOverview>('storage.rescan', 'drives', 'Rescanned drives', '/v1/storage/rescan', {}, 120_000);
  }
}
