// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /server/docker/registries/login — the registry checks the sign-in, then the server saves it. Step-up required. */
@Injectable()
export class RegistryLoginCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: { host: string; username: string; password: string }): Promise<{ ok: true }> {
    return this.host.run<{ ok: true }>('registry.login', input.host, `Signed in to registry ${input.host} as ${input.username}`, '/v1/docker/registries/login', input, 90_000);
  }
}
