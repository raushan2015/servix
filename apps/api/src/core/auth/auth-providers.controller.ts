// Author: RAUSHAN KUMAR CHAUDHARY
import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { enabledSocialProviders } from '@servix/auth';
import { Public } from './decorators.js';

@ApiTags('Sign-in')
@Public()
@Controller('auth-providers')
export class AuthProvidersController {
  /** Which SSO buttons on the Login page are live. */
  @ApiOperation({ summary: 'List the sign-in methods this panel offers' })
  @Get()
  list() {
    return enabledSocialProviders();
  }
}
