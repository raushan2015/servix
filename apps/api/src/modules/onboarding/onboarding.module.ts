// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { OnboardingController } from './onboarding.controller.js';
import { RegisterCompanyCommand } from './commands/register-company.command.js';
import { FirstRunQuery } from './queries/first-run.query.js';


@Module({ controllers: [OnboardingController], providers: [RegisterCompanyCommand, FirstRunQuery] })
export class OnboardingModule {}
