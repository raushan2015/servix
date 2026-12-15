// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/delete — step-up; files keep a restorable version. */
@Injectable()
export class DeleteEntryCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('file.delete', path, `Deleted ${path}`, '/v1/files/delete', { path }, 120_000);
  }
}
