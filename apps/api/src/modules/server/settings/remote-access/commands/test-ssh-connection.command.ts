// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/remote-access/test — connect to the SSH port and read its greeting. */
@Injectable()
export class TestSshConnectionCommand {
  constructor(private readonly host: HostActions) {}

  execute(): Promise<{ ok: boolean; banner: string | null; ms: number; target: string; error: string | null }> {
    return this.host.run<{ ok: boolean; banner: string | null; ms: number; target: string; error: string | null }>('ssh.test', 'ssh', 'Tested the SSH connection', '/v1/ssh/test', {}, 30_000);
  }
}
