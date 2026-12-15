// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { connectTelegramSchema, markNotificationsReadSchema, notificationsQuerySchema, type ConnectTelegramInput } from '@servix/validation';
import type { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { ConnectTelegramCommand } from './commands/connect-telegram.command.js';
import { DisconnectTelegramCommand } from './commands/disconnect-telegram.command.js';
import { MarkNotificationsReadCommand } from './commands/mark-notifications-read.command.js';
import { ListMyNotificationsQuery } from './queries/list-my-notifications.query.js';

/** The signed-in user's notifications (the bell). No permission beyond being signed in: they are one's own. */
@ApiTags('Notifications')
@Controller('me/notifications')
export class NotificationsController {
  constructor(
    private readonly list: ListMyNotificationsQuery,
    private readonly markRead: MarkNotificationsReadCommand,
    private readonly connectTelegram: ConnectTelegramCommand,
    private readonly disconnectTelegram: DisconnectTelegramCommand,
  ) {}

  @ApiOperation({ summary: 'List my notifications and the unread count' })
  @Get()
  mine(@Query(zod(notificationsQuerySchema)) q: z.infer<typeof notificationsQuerySchema>) {
    return this.list.run(q.limit);
  }

  @ApiOperation({ summary: 'Mark notifications as read' })
  @Post('read')
  @HttpCode(200)
  read(@Body(zod(markNotificationsReadSchema)) body: z.infer<typeof markNotificationsReadSchema>) {
    return this.markRead.execute(body.ids);
  }

  @ApiOperation({ summary: 'Send my notifications to Telegram too' })
  @Put('telegram')
  telegram(@Body(zod(connectTelegramSchema)) body: ConnectTelegramInput) {
    return this.connectTelegram.execute(body);
  }

  @ApiOperation({ summary: 'Stop sending my notifications to Telegram' })
  @Delete('telegram')
  @HttpCode(204)
  noTelegram() {
    return this.disconnectTelegram.execute();
  }
}
