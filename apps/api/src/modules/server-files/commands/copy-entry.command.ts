// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/copy */
@Injectable()
export class CopyEntryCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string, to: string): Promise<{ path: string }> {
    return this.host.run<{ path: string }>('file.copy', path, `Copied ${path} to ${to}`, '/v1/files/copy', { path, to }, 120_000);
  }
}
