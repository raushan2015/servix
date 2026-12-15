// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/rename */
@Injectable()
export class RenameEntryCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string, name: string): Promise<{ path: string }> {
    return this.host.run<{ path: string }>('file.rename', path, `Renamed ${path} to ${name}`, '/v1/files/rename', { path, name }, 120_000);
  }
}
