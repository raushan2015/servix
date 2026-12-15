// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { AiAgentsModule } from '../ai-agents/ai-agents.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ChatsController } from './chats.controller.js';
import { ArchiveChatCommand } from './commands/archive-chat.command.js';
import { AttachServerFileCommand } from './commands/attach-server-file.command.js';
import { CreateChatAttachmentLinkCommand } from './commands/create-chat-attachment-link.command.js';
import { CreateChatCommand } from './commands/create-chat.command.js';
import { DecideChatStepCommand } from './commands/decide-chat-step.command.js';
import { SendChatMessageCommand } from './commands/send-chat-message.command.js';
import { SetChatPolicyCommand } from './commands/set-chat-policy.command.js';
import { StopChatReplyCommand } from './commands/stop-chat-reply.command.js';
import { UpdateChatCommand } from './commands/update-chat.command.js';
import { UploadChatAttachmentCommand } from './commands/upload-chat-attachment.command.js';
import { TelegramInbox } from './handlers/telegram-inbox.js';
import { PublicChatAttachmentsController } from './public-chat-attachments.controller.js';
import { DownloadChatAttachmentQuery } from './queries/download-chat-attachment.query.js';
import { GetChatPolicyQuery } from './queries/get-chat-policy.query.js';
import { GetChatQuery } from './queries/get-chat.query.js';
import { ListChatModelsQuery } from './queries/list-chat-models.query.js';
import { ListChatsQuery } from './queries/list-chats.query.js';
import { PublicChatAttachmentQuery } from './queries/public-chat-attachment.query.js';
import { Assistant } from './shared/assistant.js';
import { ChatModels } from './shared/chat-models.js';
import { ChatPolicy } from './shared/chat-policy.js';

@Module({
  imports: [AiAgentsModule, NotificationsModule],
  controllers: [ChatsController, PublicChatAttachmentsController],
  providers: [
    ChatPolicy,
    ChatModels,
    Assistant,
    ListChatsQuery,
    GetChatQuery,
    ListChatModelsQuery,
    GetChatPolicyQuery,
    DownloadChatAttachmentQuery,
    PublicChatAttachmentQuery,
    CreateChatCommand,
    SendChatMessageCommand,
    UploadChatAttachmentCommand,
    AttachServerFileCommand,
    CreateChatAttachmentLinkCommand,
    UpdateChatCommand,
    ArchiveChatCommand,
    StopChatReplyCommand,
    DecideChatStepCommand,
    SetChatPolicyCommand,
    TelegramInbox,
  ],
})
export class ChatsModule {}
