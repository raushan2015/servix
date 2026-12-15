// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, Header, HttpCode, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  avatarSchema,
  preferencesSchema,
  updateProfileSchema,
  type PreferencesInput,
  type UpdateProfileInput,
} from '@servix/validation';
import { z } from 'zod';
import { Public } from '../../core/auth/decorators.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { ConfirmStepUpCommand } from './commands/confirm-step-up.command.js';
import { CreateSocketTicketCommand } from './commands/create-socket-ticket.command.js';
import { ConnectTechshanAccountCommand } from './commands/connect-techshan-account.command.js';
import { CompleteTechshanCallbackCommand } from './commands/complete-techshan-callback.command.js';
import { SyncTechshanAccountCommand } from './commands/sync-techshan-account.command.js';
import { DisconnectTechshanAccountCommand } from './commands/disconnect-techshan-account.command.js';
import { GetStepUpQuery } from './queries/get-step-up.query.js';
import { RemoveAvatarCommand } from './commands/remove-avatar.command.js';
import { SetAvatarCommand } from './commands/set-avatar.command.js';
import { UpdatePreferencesCommand } from './commands/update-preferences.command.js';
import { UpdateProfileCommand } from './commands/update-profile.command.js';
import { ExportMyDataQuery } from './queries/export-my-data.query.js';
import { GetMeQuery } from './queries/get-me.query.js';
import { GetTechshanAccountQuery } from './queries/get-techshan-account.query.js';

const connectTechshanSchema = z.object({
  panelUrl: z.string().max(500).optional(),
  returnOrigin: z.string().max(500).optional(),
});

const techshanCallbackQuerySchema = z.object({
  code: z.string().max(300).optional(),
  state: z.string().max(200).optional(),
});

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
    private readonly getTechshan: GetTechshanAccountQuery,
    private readonly connectTechshan: ConnectTechshanAccountCommand,
    private readonly completeTechshan: CompleteTechshanCallbackCommand,
    private readonly syncTechshan: SyncTechshanAccountCommand,
    private readonly disconnectTechshan: DisconnectTechshanAccountCommand,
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

  @ApiOperation({ summary: 'Get whether this panel is linked to techshan.app for mobile sync' })
  @Get('techshan-account')
  techshanAccount() {
    return this.getTechshan.run();
  }

  @ApiOperation({ summary: 'Get the techshan.app browser URL to connect this server' })
  @RequirePermission('server:manage')
  @Post('techshan-account/connect')
  @HttpCode(200)
  connectTechshanAccount(@Body(zod(connectTechshanSchema)) body: { panelUrl?: string; returnOrigin?: string }) {
    return this.connectTechshan.execute(body);
  }

  @ApiOperation({ summary: 'Finish connecting this panel after approval on techshan.app' })
  @ApiResponse({ status: 302, description: 'Redirect back to Settings › About & License' })
  @Public()
  @Get('techshan-account/callback')
  async techshanCallback(
    @Query(zod(techshanCallbackQuerySchema)) query: { code?: string; state?: string },
    @Res() res: Response,
  ): Promise<void> {
    const { redirectTo } = await this.completeTechshan.execute(query.code, query.state);
    res.redirect(302, redirectTo);
  }

  @ApiOperation({ summary: 'Sync this panel’s address and system info to techshan.app now' })
  @RequirePermission('server:manage')
  @Post('techshan-account/sync')
  @HttpCode(200)
  syncTechshanAccount() {
    return this.syncTechshan.execute();
  }

  @ApiOperation({ summary: 'Unlink this panel from techshan.app' })
  @RequirePermission('server:manage')
  @Delete('techshan-account')
  disconnectTechshanAccount() {
    return this.disconnectTechshan.execute();
  }
}
