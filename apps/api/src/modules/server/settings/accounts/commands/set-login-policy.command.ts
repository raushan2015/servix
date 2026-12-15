// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { LoginPolicy } from '@servix/types';
import type { loginPolicySchema } from '@servix/validation';
import type { z } from 'zod';
import { HostActions } from '../../../../../core/host-agent/host-actions.js';

/** POST /server/accounts/policy — password length, complexity, expiry, lockout, empty passwords, last-login line. */
@Injectable()
export class SetLoginPolicyCommand {
  constructor(private readonly host: HostActions) {}

  execute(input: z.infer<typeof loginPolicySchema>): Promise<LoginPolicy> {
    return this.host.run<LoginPolicy>('account.policy', 'login policy', `Changed the login policy: ${Object.keys(input).join(', ')}`, '/v1/accounts/policy', input, 120_000);
  }
}
