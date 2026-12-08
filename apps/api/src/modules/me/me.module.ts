import { Module } from '@nestjs/common';
import { RemoveAvatarCommand } from './commands/remove-avatar.command.js';
import { SetAvatarCommand } from './commands/set-avatar.command.js';
import { UpdatePreferencesCommand } from './commands/update-preferences.command.js';
import { UpdateProfileCommand } from './commands/update-profile.command.js';
import { ConfirmStepUpCommand } from './commands/confirm-step-up.command.js';
import { CreateSocketTicketCommand } from './commands/create-socket-ticket.command.js';
import { MeController } from './me.controller.js';
import { GetStepUpQuery } from './queries/get-step-up.query.js';
import { ExportMyDataQuery } from './queries/export-my-data.query.js';
import { GetMeQuery } from './queries/get-me.query.js';
import { MeReadModel } from './shared/me-read-model.js';

@Module({
  controllers: [MeController],
  providers: [MeReadModel, GetMeQuery, ExportMyDataQuery, UpdateProfileCommand, UpdatePreferencesCommand, SetAvatarCommand, RemoveAvatarCommand, GetStepUpQuery, ConfirmStepUpCommand, CreateSocketTicketCommand],
})
export class MeModule {}
