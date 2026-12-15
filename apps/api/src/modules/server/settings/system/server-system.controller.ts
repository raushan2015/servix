// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { consoleFontSchema, domainSchema, environmentSchema, hostnameSchema, keyboardSchema, localeSchema, promptSchema, utf8Schema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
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

/**
 * My Server › Settings › System. Reads: server:read (environment: server:manage).
 * Changes: server:manage; renaming, environment and power-off also need step-up.
 */
@ApiTags('Server Settings › System')
@Controller('server/system')
export class ServerSystemController {
  constructor(
    private readonly infoQ: SystemInfoQuery,
    private readonly reportQ: SystemReportQuery,
    private readonly localeQ: LocaleSettingsQuery,
    private readonly envQ: EnvironmentQuery,
    private readonly hostnameCmd: SetHostnameCommand,
    private readonly domainCmd: SetDomainCommand,
    private readonly promptCmd: SetPromptCommand,
    private readonly shutdownCmd: ShutdownServerCommand,
    private readonly localeCmd: SetLocaleCommand,
    private readonly utf8Cmd: SetUtf8Command,
    private readonly keyboardCmd: SetKeyboardCommand,
    private readonly fontCmd: SetConsoleFontCommand,
    private readonly envCmd: SetEnvironmentCommand,
  ) {}

  @ApiOperation({ summary: 'Get the system: hostname, OS, kernel, hardware, pending updates' })
  @Get()
  @RequirePermission('server:read')
  info() {
    return this.infoQ.run();
  }

  @ApiOperation({ summary: 'Get a system report (plain text)' })
  @Get('report')
  @RequirePermission('server:read')
  report() {
    return this.reportQ.run();
  }

  @ApiOperation({ summary: 'Get the language, locale, keyboard and console font' })
  @Get('locale')
  @RequirePermission('server:read')
  locale() {
    return this.localeQ.run();
  }

  /** Values can be credentials even with masking: owner only. */
  @ApiOperation({ summary: 'Get the system environment variables (secrets hidden)' })
  @Get('environment')
  @RequirePermission('server:manage')
  environment() {
    return this.envQ.run();
  }

  @ApiOperation({ summary: 'Rename the server' })
  @Post('hostname')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  hostname(@Body(zod(hostnameSchema)) body: z.infer<typeof hostnameSchema>) {
    return this.hostnameCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the domain name' })
  @Post('domain')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  domain(@Body(zod(domainSchema)) body: z.infer<typeof domainSchema>) {
    return this.domainCmd.execute(body);
  }

  @ApiOperation({ summary: 'Show or hide the hostname in shell prompts' })
  @Post('prompt')
  @HttpCode(200)
  @RequirePermission('server:manage')
  prompt(@Body(zod(promptSchema)) body: z.infer<typeof promptSchema>) {
    return this.promptCmd.execute(body);
  }

  @ApiOperation({ summary: 'Shut the server down' })
  @Post('shutdown')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  shutdown() {
    return this.shutdownCmd.execute();
  }

  @ApiOperation({ summary: 'Set the system locale' })
  @Post('locale')
  @HttpCode(200)
  @RequirePermission('server:manage')
  setLocale(@Body(zod(localeSchema)) body: z.infer<typeof localeSchema>) {
    return this.localeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Turn UTF-8 on or off for the system locale' })
  @Post('locale/utf8')
  @HttpCode(200)
  @RequirePermission('server:manage')
  utf8(@Body(zod(utf8Schema)) body: z.infer<typeof utf8Schema>) {
    return this.utf8Cmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the keyboard layout' })
  @Post('locale/keyboard')
  @HttpCode(200)
  @RequirePermission('server:manage')
  keyboard(@Body(zod(keyboardSchema)) body: z.infer<typeof keyboardSchema>) {
    return this.keyboardCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the console font' })
  @Post('locale/font')
  @HttpCode(200)
  @RequirePermission('server:manage')
  font(@Body(zod(consoleFontSchema)) body: z.infer<typeof consoleFontSchema>) {
    return this.fontCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the system environment variables' })
  @Post('environment')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  setEnvironment(@Body(zod(environmentSchema)) body: z.infer<typeof environmentSchema>) {
    return this.envCmd.execute(body);
  }
}
