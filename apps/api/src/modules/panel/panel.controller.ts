// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../core/auth/decorators.js';
import { GetPanelInfoQuery } from './queries/get-panel-info.query.js';

@ApiTags('Sign-in')
@Public()
@Controller('panel')
export class PanelController {
  constructor(private readonly info: GetPanelInfoQuery) {}

  /** The first thing a phone app asks an address it is given. */
  @ApiOperation({ summary: 'Get what this panel is: product, version and how to sign in' })
  @Get()
  get() {
    return this.info.run();
  }
}
