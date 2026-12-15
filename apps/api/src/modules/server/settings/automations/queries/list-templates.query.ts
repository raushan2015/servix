// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { AutomationTemplate } from '@servix/types';
import { AUTOMATION_TEMPLATES } from '../shared/templates-catalog.js';

/** GET /server/automations/templates — curated, audited Linux administration script templates. */
@Injectable()
export class ListTemplatesQuery {
  run(): AutomationTemplate[] {
    return AUTOMATION_TEMPLATES;
  }
}
