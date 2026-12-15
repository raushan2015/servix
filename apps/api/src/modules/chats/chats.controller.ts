// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  attachServerFileSchema,
  CHAT_MAX_ATTACHMENT_BYTES,
  chatAttachmentUploadQuerySchema,
  chatListQuerySchema,
  chatPolicySchema,
  decideChatStepSchema,
  freshQuerySchema,
  sendChatMessageSchema,
  updateChatSchema,
  type ChatPolicyInput,
  type SendChatMessageInput,
  type UpdateChatInput,
} from '@servix/validation';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { problem } from '../../core/errors/problem.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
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
import { DownloadChatAttachmentQuery } from './queries/download-chat-attachment.query.js';
import { GetChatPolicyQuery } from './queries/get-chat-policy.query.js';
import { GetChatQuery } from './queries/get-chat.query.js';
import { ListChatModelsQuery } from './queries/list-chat-models.query.js';
import { ListChatsQuery } from './queries/list-chats.query.js';

const uuid = z.uuid();
const stepId = z.union([z.uuid(), z.literal('all')]);
const downloadQuery = z.object({ inline: z.enum(['0', '1']).default('0') });

/**
 * AI Chat: a person asks for something to be done on the server and an AI agent the server is signed in to does
 * it. An answer runs commands as root, so the whole of it is the server owner's: server:manage.
 */
@ApiTags('AI Chat')
@Controller('chats')
@RequirePermission('server:manage')
export class ChatsController {
  constructor(
    private readonly list: ListChatsQuery,
    private readonly get: GetChatQuery,
    private readonly chatModels: ListChatModelsQuery,
    private readonly getPolicy: GetChatPolicyQuery,
    private readonly downloadAttachmentQuery: DownloadChatAttachmentQuery,
    private readonly create: CreateChatCommand,
    private readonly send: SendChatMessageCommand,
    private readonly uploadAttachmentCmd: UploadChatAttachmentCommand,
    private readonly attachServerFileCmd: AttachServerFileCommand,
    private readonly createAttachmentLinkCmd: CreateChatAttachmentLinkCommand,
    private readonly update: UpdateChatCommand,
    private readonly archive: ArchiveChatCommand,
    private readonly stop: StopChatReplyCommand,
    private readonly decide: DecideChatStepCommand,
    private readonly setPolicy: SetChatPolicyCommand,
  ) {}

  @ApiOperation({ summary: 'List my AI Chat conversations' })
  @Get()
  mine(@Query(zod(chatListQuerySchema)) q: z.infer<typeof chatListQuerySchema>) {
    return this.list.run(q.q);
  }

  @ApiOperation({ summary: 'Start a conversation' })
  @Post()
  start() {
    return this.create.execute();
  }

  @ApiOperation({ summary: 'List the AI agents and models AI Chat can use' })
  @Get('models')
  models(@Query(zod(freshQuerySchema)) { fresh }: z.infer<typeof freshQuerySchema>) {
    return this.chatModels.run(fresh === 'true');
  }

  @ApiOperation({ summary: 'Get what the assistant may do without asking' })
  @Get('policy')
  policy() {
    return this.getPolicy.run();
  }

  @ApiOperation({ summary: 'Set what the assistant may do without asking' })
  @Put('policy')
  changePolicy(@Body(zod(chatPolicySchema)) body: ChatPolicyInput) {
    return this.setPolicy.execute(body.policy);
  }

  @ApiOperation({ summary: 'Get a conversation with its messages and commands' })
  @Get(':id')
  one(@Param('id', zod(uuid)) id: string) {
    return this.get.run(id);
  }

  @ApiOperation({ summary: 'Rename a conversation or change its agent and model' })
  @Patch(':id')
  change(@Param('id', zod(uuid)) id: string, @Body(zod(updateChatSchema)) body: UpdateChatInput) {
    return this.update.execute(id, body);
  }

  @ApiOperation({ summary: 'Delete a conversation' })
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', zod(uuid)) id: string) {
    return this.archive.execute(id);
  }

  @ApiOperation({ summary: 'Upload an image or file attachment for a conversation' })
  @Put(':id/attachments')
  uploadAttachment(
    @Param('id', zod(uuid)) id: string,
    @Query(zod(chatAttachmentUploadQuerySchema)) q: z.infer<typeof chatAttachmentUploadQuerySchema>,
    @Req() req: Request,
  ) {
    if (Number(req.headers['content-length'] ?? 0) > CHAT_MAX_ATTACHMENT_BYTES) throw problem(413, 'TOO_LARGE', 'Attachments up to 50 MB are supported');
    return this.uploadAttachmentCmd.execute(id, q.name, q.mime, req);
  }

  @ApiOperation({ summary: 'Attach an existing server file to a conversation' })
  @Post(':id/attachments/from-server')
  attachServerFile(@Param('id', zod(uuid)) id: string, @Body(zod(attachServerFileSchema)) body: z.infer<typeof attachServerFileSchema>) {
    return this.attachServerFileCmd.execute(id, body.path);
  }

  @ApiOperation({ summary: 'Download or preview a chat attachment' })
  @ApiOkResponse({ description: 'The attached file, with its own type', content: { '*/*': { schema: { type: 'string', format: 'binary' } } } })
  @Get(':id/attachments/:attachmentId')
  downloadAttachment(
    @Param('id', zod(uuid)) id: string,
    @Param('attachmentId', zod(uuid)) attachmentId: string,
    @Query(zod(downloadQuery)) q: z.infer<typeof downloadQuery>,
    @Res() res: Response,
  ) {
    return this.downloadAttachmentQuery.run(id, attachmentId, q.inline === '1', res);
  }

  @ApiOperation({ summary: 'Create a short-lived download link for a chat attachment' })
  @Post(':id/attachments/:attachmentId/link')
  createAttachmentLink(@Param('id', zod(uuid)) id: string, @Param('attachmentId', zod(uuid)) attachmentId: string) {
    return this.createAttachmentLinkCmd.execute(id, attachmentId);
  }

  @ApiOperation({ summary: 'Send a message; the answer is written in the background' })
  @Post(':id/messages')
  message(@Param('id', zod(uuid)) id: string, @Body(zod(sendChatMessageSchema)) body: SendChatMessageInput) {
    return this.send.execute(id, body.content, body.attachmentIds ?? []);
  }

  @ApiOperation({ summary: 'Stop an answer being written' })
  @Post(':id/messages/:messageId/stop')
  @HttpCode(204)
  stopReply(@Param('id', zod(uuid)) id: string, @Param('messageId', zod(uuid)) messageId: string) {
    return this.stop.execute(id, messageId);
  }

  @ApiOperation({ summary: 'Allow or refuse a command an answer waits on' })
  @Post(':id/messages/:messageId/steps/:stepId')
  @HttpCode(200)
  decideStep(@Param('id', zod(uuid)) id: string, @Param('messageId', zod(uuid)) messageId: string, @Param('stepId', zod(stepId)) step: string, @Body(zod(decideChatStepSchema)) body: z.infer<typeof decideChatStepSchema>) {
    return this.decide.execute(id, messageId, step, body.allow);
  }
}
