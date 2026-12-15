// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { SendFeedbackCommand } from './commands/send-feedback.command.js';
import { FeedbackController } from './feedback.controller.js';
import { GetFeedbackStatusQuery } from './queries/get-feedback-status.query.js';

/** Feedback: a person writes to Servix's support from inside the panel, by email through this server's own mail server. */
@Module({
  controllers: [FeedbackController],
  providers: [GetFeedbackStatusQuery, SendFeedbackCommand],
})
export class FeedbackModule {}
