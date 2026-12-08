import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { NoticeTone } from '@servix/events';
import { ANY_EVENT, type AnyEvent } from '../../../core/events/domain-event-bus.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { NotificationService } from '../shared/notification-service.js';

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1).replace(/_/g, ' ') : s);
/** The colour a severity is marked with in an email. */
const SEVERITY_TONE: Record<string, NoticeTone> = { info: 'info', success: 'success', warning: 'warning', critical: 'danger' };

/** Turns domain events into notifications for the people they concern. */
@Injectable()
export class NotificationTriggers {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  @OnEvent(ANY_EVENT, { async: true, promisify: true })
  async onAny({ name, payload }: AnyEvent) {
    const e = payload as typeof payload & Record<string, any>;
    const actorId = e.actor?.type === 'user' ? e.actor.id : null;
    switch (name) {
      case 'system.alert_raised':
        await this.notifications.notify({ orgId: e.orgId, userIds: await this.notifications.admins(e.orgId), kind: 'system_alert', title: `Alert: ${e.title}`, body: `Severity: ${e.severity}`, link: '/systems', tone: SEVERITY_TONE[e.severity], facts: { text: null, rows: [{ label: 'Alert', value: e.title }, { label: 'Severity', value: cap(e.severity), tone: SEVERITY_TONE[e.severity] ?? 'warning' }] } });
        return;
      case 'security.two_factor_disabled':
      case 'security.passkey_added':
        // Tell the account owner — if it wasn't them, they need to know now.
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: [e.userId],
          kind: 'security',
          title: name === 'security.passkey_added' ? `A passkey was added to your account${e.name ? ` (${e.name})` : ''}` : 'Two-factor authentication was turned off on your account',
          body: 'If this was not you, change your password and review Profile › Security now.',
          link: '/profile?tab=security',
        });
        return;
      default:
        return;
    }
  }
}
