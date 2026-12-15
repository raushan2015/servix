// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FEEDBACK_MAX_ATTACHMENT_BYTES, FEEDBACK_MAX_FILES, feedbackSchema, type FeedbackInput } from '@servix/validation';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { SendFeedbackCommand, type FeedbackFile } from './commands/send-feedback.command.js';
import { GetFeedbackStatusQuery } from './queries/get-feedback-status.query.js';

/** Feedback to Servix's support. No permission beyond being signed in: everyone may report a problem. */
@ApiTags('Feedback')
@Controller('feedback')
export class FeedbackController {
  constructor(
    private readonly status: GetFeedbackStatusQuery,
    private readonly sendFeedback: SendFeedbackCommand,
  ) {}

  @ApiOperation({ summary: 'Get whether feedback can be sent and the attachment limit' })
  @Get()
  get() {
    return this.status.run();
  }

  /** Multipart form data: the fields `kind`, `subject`, `message` and the attachments as `files`. */
  @ApiOperation({ summary: 'Send feedback to Servix support' })
  @Post()
  @HttpCode(200)
  // A single file can never be bigger than all of them together may be; the sum is checked by the command.
  @UseInterceptors(FilesInterceptor('files', FEEDBACK_MAX_FILES, { limits: { fileSize: FEEDBACK_MAX_ATTACHMENT_BYTES } }))
  send(@Body(zod(feedbackSchema)) body: FeedbackInput, @UploadedFiles() files: FeedbackFile[] | undefined) {
    return this.sendFeedback.execute(body, files ?? []);
  }
}
