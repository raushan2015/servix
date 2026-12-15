// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/move */
@Injectable()
export class MoveEntryCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string, to: string): Promise<{ path: string }> {
    return this.host.run<{ path: string }>('file.move', path, `Moved ${path} to ${to}`, '/v1/files/move', { path, to }, 120_000);
  }
}
