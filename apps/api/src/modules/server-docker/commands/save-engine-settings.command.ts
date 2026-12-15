// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { engineSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../core/host-agent/host-actions.js';

export interface SaveEngineResult {
  result: 'applied' | 'restart' | 'unchanged';
  restartNeeded: string[];
}

/** POST /server/docker/engine — change the engine's settings (the form, or the whole file). Step-up required. */
@Injectable()
export class SaveEngineSettingsCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof engineSettingsSchema>): Promise<SaveEngineResult> {
    return this.host.run<SaveEngineResult>('docker.engine_settings', 'daemon.json', input.raw != null ? 'Edited the Docker engine settings file' : 'Changed the Docker engine settings', '/v1/docker/engine', input, 90_000);
  }
}
