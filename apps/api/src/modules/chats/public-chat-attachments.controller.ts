// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Public } from '../../core/auth/decorators.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { PublicChatAttachmentQuery } from './queries/public-chat-attachment.query.js';

/** Short-lived download links for AI Chat attachments (for native mobile browser downloads). */
@ApiTags('AI Chat')
@Controller('public/chat-attachments')
export class PublicChatAttachmentsController {
  constructor(private readonly downloadQuery: PublicChatAttachmentQuery) {}

  @ApiOperation({ summary: 'Download a chat attachment via a short-lived link' })
  @ApiOkResponse({ description: 'The attached file, streamed as an attachment', content: { '*/*': { schema: { type: 'string', format: 'binary' } } } })
  @Get(':token')
  @Public()
  download(@Param('token', zod(z.string().regex(/^[A-Za-z0-9_-]{20,64}$/).meta({ example: 'q8Xr2mT5vLk9PzW3nB7c' }))) token: string, @Res() res: Response) {
    return this.downloadQuery.run(token, res);
  }
}
