// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { addMemberSchema, updateMemberSchema, type AddMemberInput, type UpdateMemberInput } from '@servix/validation';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { AddMemberCommand } from './commands/add-member.command.js';
import { RemoveMemberCommand } from './commands/remove-member.command.js';
import { ResetMemberPasswordCommand } from './commands/reset-member-password.command.js';
import { UpdateMemberCommand } from './commands/update-member.command.js';

/**
 * Settings › Users & Roles: the people of this server. Administrators add them, say what they may do and remove
 * them (the list itself is GET /settings/members). Who may reach a server is as serious as anything done on it:
 * every change asks for the password again.
 */
@ApiTags('Panel Settings')
@Controller('settings/members')
@RequirePermission('members:manage')
@RequireStepUp()
export class MembersController {
  constructor(
    private readonly add: AddMemberCommand,
    private readonly update: UpdateMemberCommand,
    private readonly remove: RemoveMemberCommand,
    private readonly resetPassword: ResetMemberPasswordCommand,
  ) {}

  @ApiOperation({ summary: 'Add a member' })
  @Post()
  create(@Body(zod(addMemberSchema)) body: AddMemberInput) {
    return this.add.execute(body);
  }

  @ApiOperation({ summary: 'Change a member\'s role or areas' })
  @Patch(':id')
  change(@Param('id', new ParseUUIDPipe()) id: string, @Body(zod(updateMemberSchema)) body: UpdateMemberInput) {
    return this.update.execute(id, body);
  }

  @ApiOperation({ summary: 'Remove a member' })
  @Delete(':id')
  @HttpCode(204)
  delete(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.remove.execute(id);
  }

  @ApiOperation({ summary: 'Reset a member\'s password (the new one is shown once)' })
  @Post(':id/password')
  @HttpCode(200)
  password(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.resetPassword.execute(id);
  }
}
