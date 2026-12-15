// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/registries/logout — forget the saved sign-in. */
@Injectable()
export class RegistryLogoutCommand {
  constructor(private readonly host: HostActions) {}

  execute(host: string): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('registry.logout', host, `Signed out of registry ${host}`, '/v1/docker/registries/logout', { host }, 30_000);
  }
}
