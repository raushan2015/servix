// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { activityQuerySchema, ListActivityQuery, type ActivityQuery } from './queries/list-activity.query.js';

@ApiTags('Activity')
@Controller('activity')
export class ActivityController {
  constructor(private readonly listActivity: ListActivityQuery) {}

  @ApiOperation({ summary: 'List recent activity, newest first' })
  @Get()
  list(@Query(zod(activityQuerySchema)) q: ActivityQuery) {
    return this.listActivity.run(q);
  }
}
