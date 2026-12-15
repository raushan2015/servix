// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { registerSchema, type RegisterInput } from '@servix/validation';
import type { Response } from 'express';
import { Public } from '../../core/auth/decorators.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RegisterCompanyCommand } from './commands/register-company.command.js';
import { FirstRunQuery } from './queries/first-run.query.js';

@ApiTags('Onboarding')
@Public()
@Controller('onboarding')
export class OnboardingController {
  constructor(
    private readonly registerCompany: RegisterCompanyCommand,
    private readonly firstRun: FirstRunQuery,
  ) {}

  @ApiOperation({ summary: 'Get whether this install has an account yet' })
  @Get('status')
  status() {
    return this.firstRun.run();
  }

  @ApiOperation({ summary: 'Create the first account and workspace' })
  @Post('register')
  async register(@Body(zod(registerSchema)) input: RegisterInput, @Res({ passthrough: true }) res: Response) {
    const { cookies, body } = await this.registerCompany.execute(input);
    if (cookies.length) res.setHeader('Set-Cookie', cookies);
    return body;
  }
}
