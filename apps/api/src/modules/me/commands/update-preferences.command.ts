// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { Me } from '@servix/types';
import type { PreferencesInput } from '@servix/validation';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { mergePreferences } from '../../../core/database/preferences.js';
import { MeReadModel } from '../shared/me-read-model.js';

/** PATCH /me/preferences — merges into User.preferences (Preferences + Notifications tabs). */
@Injectable()
export class UpdatePreferencesCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly readModel: MeReadModel,
  ) {}

  async execute(input: PreferencesInput): Promise<Me> {
    const { userId } = currentContext();
    await mergePreferences(this.prisma, userId!, input);
    return this.readModel.get();
  }
}
