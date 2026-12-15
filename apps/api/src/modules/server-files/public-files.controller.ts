// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Public } from '../../core/auth/decorators.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { SharedDownloadQuery } from './queries/shared-download.query.js';

/** Share links (no sign-in): valid until they expire. */
@ApiTags('Files')
@Controller('public/files')
export class PublicFilesController {
  constructor(private readonly shared: SharedDownloadQuery) {}

  @ApiOperation({ summary: 'Download the file behind a share link' })
  @ApiOkResponse({ description: 'The file, with its own type, as an attachment', content: { '*/*': { schema: { type: 'string', format: 'binary' } } } })
  @Get(':token')
  @Public()
  download(@Param('token', zod(z.string().regex(/^[A-Za-z0-9_-]{20,64}$/).meta({ example: 'q8Xr2mT5vLk9PzW3nB7c' }))) token: string, @Res() res: Response) {
    return this.shared.run(token, res);
  }
}
