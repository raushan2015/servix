// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { SetConsoleFontCommand } from './commands/set-console-font.command.js';
import { SetDomainCommand } from './commands/set-domain.command.js';
import { SetEnvironmentCommand } from './commands/set-environment.command.js';
import { SetHostnameCommand } from './commands/set-hostname.command.js';
import { SetKeyboardCommand } from './commands/set-keyboard.command.js';
import { SetLocaleCommand } from './commands/set-locale.command.js';
import { SetPromptCommand } from './commands/set-prompt.command.js';
import { SetUtf8Command } from './commands/set-utf8.command.js';
import { ShutdownServerCommand } from './commands/shutdown-server.command.js';
import { EnvironmentQuery } from './queries/environment.query.js';
import { LocaleSettingsQuery } from './queries/locale-settings.query.js';
import { SystemInfoQuery } from './queries/system-info.query.js';
import { SystemReportQuery } from './queries/system-report.query.js';
import { ServerSystemController } from './server-system.controller.js';

@Module({ controllers: [ServerSystemController], providers: [SetConsoleFontCommand, SetDomainCommand, SetEnvironmentCommand, SetHostnameCommand, SetKeyboardCommand, SetLocaleCommand, SetPromptCommand, SetUtf8Command, ShutdownServerCommand, EnvironmentQuery, LocaleSettingsQuery, SystemInfoQuery, SystemReportQuery] })
export class ServerSystemModule {}
