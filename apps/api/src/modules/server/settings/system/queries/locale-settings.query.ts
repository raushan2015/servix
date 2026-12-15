// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LocaleSettings } from '@servix/types';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** GET /server/system/locale — language, locale, keyboard layout and console font. */
@Injectable()
export class LocaleSettingsQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(): Promise<LocaleSettings> {
    return this.agent.get<LocaleSettings>('/v1/locale', 60_000);
  }
}
