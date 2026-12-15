// Author: RAUSHAN KUMAR CHAUDHARY
import { Global, Module } from '@nestjs/common';
import { SecretBox } from '../../core/secrets/secret-box.js';
import { ConnectTelegramCommand } from './commands/connect-telegram.command.js';
import { DisconnectTelegramCommand } from './commands/disconnect-telegram.command.js';
import { MarkNotificationsReadCommand } from './commands/mark-notifications-read.command.js';
import { NotificationTriggers } from './handlers/notification-triggers.js';
import { NotificationsController } from './notifications.controller.js';
import { ListMyNotificationsQuery } from './queries/list-my-notifications.query.js';
import { NotificationService } from './shared/notification-service.js';
import { Telegram } from './shared/telegram.js';

/** Notifications: triggers from domain events, delivery (bell, email, the person's Telegram), the user's feed. */
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [SecretBox, Telegram, NotificationService, NotificationTriggers, ListMyNotificationsQuery, MarkNotificationsReadCommand, ConnectTelegramCommand, DisconnectTelegramCommand],
  exports: [NotificationService, Telegram],
})
export class NotificationsModule {}
