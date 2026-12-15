// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { RemoveAvatarCommand } from './commands/remove-avatar.command.js';
import { SetAvatarCommand } from './commands/set-avatar.command.js';
import { UpdatePreferencesCommand } from './commands/update-preferences.command.js';
import { UpdateProfileCommand } from './commands/update-profile.command.js';
import { ConfirmStepUpCommand } from './commands/confirm-step-up.command.js';
import { CreateSocketTicketCommand } from './commands/create-socket-ticket.command.js';
import { ConnectTechshanAccountCommand } from './commands/connect-techshan-account.command.js';
import { CompleteTechshanCallbackCommand } from './commands/complete-techshan-callback.command.js';
import { SyncTechshanAccountCommand } from './commands/sync-techshan-account.command.js';
import { DisconnectTechshanAccountCommand } from './commands/disconnect-techshan-account.command.js';
import { MeController } from './me.controller.js';
import { GetStepUpQuery } from './queries/get-step-up.query.js';
import { ExportMyDataQuery } from './queries/export-my-data.query.js';
import { GetMeQuery } from './queries/get-me.query.js';
import { GetTechshanAccountQuery } from './queries/get-techshan-account.query.js';
import { MeReadModel } from './shared/me-read-model.js';
import { TechshanLinkService } from './shared/techshan-link.service.js';

@Module({
  controllers: [MeController],
  providers: [
    MeReadModel,
    TechshanLinkService,
    GetMeQuery,
    ExportMyDataQuery,
    UpdateProfileCommand,
    UpdatePreferencesCommand,
    SetAvatarCommand,
    RemoveAvatarCommand,
    GetStepUpQuery,
    ConfirmStepUpCommand,
    CreateSocketTicketCommand,
    GetTechshanAccountQuery,
    ConnectTechshanAccountCommand,
    CompleteTechshanCallbackCommand,
    SyncTechshanAccountCommand,
    DisconnectTechshanAccountCommand,
  ],
})
export class MeModule {}
