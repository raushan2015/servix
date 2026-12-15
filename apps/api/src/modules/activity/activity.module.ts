// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { AuditWriter } from '../audit/handlers/audit-writer.js';
import { ActivityController } from './activity.controller.js';
import { ActivityWriter } from './handlers/activity-writer.js';
import { ListActivityQuery } from './queries/list-activity.query.js';

/** Activity feed (read) + event handlers that write the feed and the audit log. */
@Module({ controllers: [ActivityController], providers: [ListActivityQuery, ActivityWriter, AuditWriter] })
export class ActivityModule {}
