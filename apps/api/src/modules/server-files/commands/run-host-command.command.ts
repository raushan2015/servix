// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ExecResult } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/files/exec — one shell command on the host, in a folder (step-up; every command is audited). */
@Injectable()
export class RunHostCommandCommand {
  constructor(private readonly host: HostActions) {}

  execute(command: string, cwd: string): Promise<ExecResult> {
    return this.host.run<ExecResult>('host.exec', cwd, `Ran "${command.slice(0, 80)}" on the server in ${cwd}`, '/v1/shell/exec', { command, cwd }, 70_000);
  }
}
