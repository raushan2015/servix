// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { FileContent } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/write — save text; the previous content is kept as a version. */
@Injectable()
export class WriteFileCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: { path: string; content: string; expectedModifiedAt?: string }): Promise<FileContent> {
    return this.host.run<FileContent>('file.write', input.path, `Edited ${input.path}`, '/v1/files/write', input, 120_000);
  }
}
