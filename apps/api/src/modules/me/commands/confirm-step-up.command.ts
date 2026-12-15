// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { verifyPassword } from 'better-auth/crypto';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { StepUpService } from '../../../core/auth/step-up.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';

/** POST /me/step-up — re-enter the password to unlock high-risk actions for 3 hours. */
@Injectable()
export class ConfirmStepUpCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stepUp: StepUpService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(password: string): Promise<{ until: string }> {
    const { userId, sessionId, organizationId } = currentContext();
    // A password confirmation belongs to a person at a browser: a key cannot confirm for itself.
    if (sessionId?.startsWith('key:')) throw problem(403, 'STEP_UP_NEEDS_SESSION', 'Sign in to the panel to confirm your password; an API key cannot.');
    if ((await this.stepUp.failures(userId!)) >= 5) throw problem(429, 'STEP_UP_LOCKED', 'Too many wrong passwords — try again in 10 minutes');
    const account = await this.prisma.account.findFirst({ where: { userId, providerId: 'credential' }, select: { password: true } });
    if (!account?.password) throw problem(400, 'NO_PASSWORD', 'Your account has no password (SSO sign-in); set one first');
    if (!(await verifyPassword({ hash: account.password, password }))) {
      await this.stepUp.countFailure(userId!);
      this.bus.emit('security.step_up_failed', { orgId: organizationId!, actor: currentActor(), userId: userId! });
      throw problem(401, 'WRONG_PASSWORD', 'That password is not correct');
    }
    const until = await this.stepUp.grant(sessionId!);
    this.bus.emit('security.step_up', { orgId: organizationId!, actor: currentActor(), userId: userId! });
    return { until: until.toISOString() };
  }
}
