// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/create — new empty file. */
@Injectable()
export class CreateFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(path: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('file.create', path, `Created file ${path}`, '/v1/files/create', { path }, 120_000);
  }
}
