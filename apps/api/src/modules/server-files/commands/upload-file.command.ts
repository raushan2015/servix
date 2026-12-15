// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileEntry } from '@servix/types';
import type { Request } from 'express';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { q } from '../shared/sensitive.js';

/** PUT /server/files/upload — streams the body to the agent (no buffering). Overwrites need step-up (checked by the controller). */
@Injectable()
export class UploadFileCommand {
  constructor(private readonly host: HostActions) {}

  async execute(req: Request, dir: string, name: string, overwrite: boolean): Promise<FileEntry> {
    const entry = await this.host.agent.upload<FileEntry>(`/v1/files/upload?dir=${q(dir)}&name=${encodeURIComponent(name)}&overwrite=${overwrite ? 1 : 0}`, req);
    this.host.record('file.upload', entry.path, `Uploaded ${entry.path}`);
    return entry;
  }
}
