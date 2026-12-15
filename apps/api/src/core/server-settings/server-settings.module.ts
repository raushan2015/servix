// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { EmailServer } from './email-server.js';
import { PanelAddress } from './panel-address.js';
import { ServerSettings } from './server-settings.js';

/** Settings of the whole install that are entered in the panel instead of a file on the server. */
@Global()
@Module({ providers: [ServerSettings, PanelAddress, EmailServer], exports: [ServerSettings, PanelAddress, EmailServer] })
export class ServerSettingsModule {}
