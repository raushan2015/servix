// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/restore — step-up. */
@Injectable()
export class RestoreVersionCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string, version: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('file.restore', path, `Restored ${path} to an earlier version`, '/v1/files/restore', { path, version }, 120_000);
  }
}
