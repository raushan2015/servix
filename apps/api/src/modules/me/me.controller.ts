import { Body, Controller, Delete, Get, Header, HttpCode, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  avatarSchema,
  preferencesSchema,
  updateProfileSchema,
  type PreferencesInput,
  type UpdateProfileInput,
} from '@servix/validation';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { ConfirmStepUpCommand } from './commands/confirm-step-up.command.js';
import { CreateSocketTicketCommand } from './commands/create-socket-ticket.command.js';
import { GetStepUpQuery } from './queries/get-step-up.query.js';
import { RemoveAvatarCommand } from './commands/remove-avatar.command.js';
import { SetAvatarCommand } from './commands/set-avatar.command.js';
import { UpdatePreferencesCommand } from './commands/update-preferences.command.js';
import { UpdateProfileCommand } from './commands/update-profile.command.js';
import { ExportMyDataQuery } from './queries/export-my-data.query.js';
import { GetMeQuery } from './queries/get-me.query.js';

/** The signed-in user's own account — any role may read and change it. */
@ApiTags('Profile')
@Controller('me')
export class MeController {
  constructor(
    private readonly getMe: GetMeQuery,
    private readonly exportMyData: ExportMyDataQuery,
    private readonly updateProfile: UpdateProfileCommand,
    private readonly updatePreferences: UpdatePreferencesCommand,
    private readonly setAvatar: SetAvatarCommand,
    private readonly removeAvatar: RemoveAvatarCommand,
    private readonly stepUpStatus: GetStepUpQuery,
    private readonly confirmStepUp: ConfirmStepUpCommand,
    private readonly socketTicket: CreateSocketTicketCommand,
  ) {}

  @ApiOperation({ summary: 'Get whether high-risk actions are unlocked, and until when' })
  @Get('step-up')
  stepUp() {
    return this.stepUpStatus.run();
  }

  @ApiOperation({ summary: 'Unlock high-risk actions for 3 hours with my password' })
  @Post('step-up')
  @HttpCode(200)
  confirm(@Body(zod(z.object({ password: z.string().min(1).max(200) }))) body: { password: string }) {
    return this.confirmStepUp.execute(body.password);
  }

  /** For the phone apps: they have no cookie to open a WebSocket with. */
  @ApiOperation({ summary: 'Get a one-time ticket that opens a terminal, shell or console WebSocket' })
  @Post('socket-ticket')
  @HttpCode(200)
  createSocketTicket() {
    return this.socketTicket.execute();
  }

  @ApiOperation({ summary: 'Get me: user, organization, role and permissions' })
  @Get()
  me() {
    return this.getMe.run();
  }

  @ApiOperation({ summary: 'Update my profile' })
  @Patch()
  update(@Body(zod(updateProfileSchema)) body: UpdateProfileInput) {
    return this.updateProfile.execute(body);
  }

  @ApiOperation({ summary: 'Update my preferences' })
  @Patch('preferences')
  preferences(@Body(zod(preferencesSchema)) body: PreferencesInput) {
    return this.updatePreferences.execute(body);
  }

  @ApiOperation({ summary: 'Set my avatar' })
  @Put('avatar')
  avatar(@Body(zod(avatarSchema)) body: { dataUrl: string }) {
    return this.setAvatar.execute(body.dataUrl);
  }

  @ApiOperation({ summary: 'Remove my avatar' })
  @Delete('avatar')
  deleteAvatar() {
    return this.removeAvatar.execute();
  }

  @ApiOperation({ summary: 'Download everything stored about me (JSON)' })
  @Get('export')
  @Header('content-disposition', 'attachment; filename="my-data.json"')
  export() {
    return this.exportMyData.run();
  }
}
