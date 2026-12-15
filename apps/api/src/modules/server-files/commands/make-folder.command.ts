// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/mkdir */
@Injectable()
export class MakeFolderCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('folder.create', path, `Created folder ${path}`, '/v1/files/mkdir', { path }, 120_000);
  }
}
