// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { panelAddressSchema, serverEmailSchema, type PanelAddressInput, type ServerEmailInput } from '@servix/validation';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { CopyDatabaseCommand } from './commands/copy-database.command.js';
import { SendTestEmailCommand } from './commands/send-test-email.command.js';
import { UpdateEmailServerCommand } from './commands/update-email-server.command.js';
import { UpdatePanelAddressCommand } from './commands/update-panel-address.command.js';
import { ListDatabaseCopiesQuery } from './queries/list-database-copies.query.js';
import { GetEmailServerQuery } from './queries/get-email-server.query.js';
import { GetPanelAddressQuery } from './queries/get-panel-address.query.js';

/**
 * Settings of the whole install — what used to be lines in a file on the server. Only the organization that
 * owns the server reaches them, and a change asks for the password again.
 */
@ApiTags('Panel Settings')
@Controller('settings/server')
@RequirePermission('server:manage')
export class ServerSettingsController {
  constructor(
    private readonly email: GetEmailServerQuery,
    private readonly updateEmail: UpdateEmailServerCommand,
    private readonly testEmail: SendTestEmailCommand,
    private readonly address: GetPanelAddressQuery,
    private readonly updateAddress: UpdatePanelAddressCommand,
    private readonly copies: ListDatabaseCopiesQuery,
    private readonly copyDatabase: CopyDatabaseCommand,
  ) {}

  @ApiOperation({ summary: 'Get the mail server settings' })
  @Get('email')
  getEmail() {
    return this.email.run();
  }

  @ApiOperation({ summary: 'Save the mail server settings' })
  @Put('email')
  @RequireStepUp()
  putEmail(@Body(zod(serverEmailSchema)) body: ServerEmailInput) {
    return this.updateEmail.execute(body);
  }

  @ApiOperation({ summary: 'Send a test email' })
  @Post('email/test')
  @HttpCode(200)
  sendTest() {
    return this.testEmail.execute();
  }

  @ApiOperation({ summary: 'Get the panel\'s address and the addresses sign-in is accepted from' })
  @Get('address')
  getAddress() {
    return this.address.run();
  }

  @ApiOperation({ summary: 'Save the panel\'s address and sign-in addresses' })
  @Put('address')
  @RequireStepUp()
  putAddress(@Body(zod(panelAddressSchema)) body: PanelAddressInput) {
    return this.updateAddress.execute(body);
  }

  @ApiOperation({ summary: 'List copies of the panel\'s database' })
  @Get('database/copies')
  getDatabaseCopies() {
    return this.copies.run();
  }

  @ApiOperation({ summary: 'Copy the panel\'s database now' })
  @Post('database/copies')
  @HttpCode(200)
  postDatabaseCopy() {
    return this.copyDatabase.execute();
  }
}
