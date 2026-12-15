// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger } from '@nestjs/common';
import { renderEmail, type Notice, type NoticeIcon, type NoticeRow, type NoticeTone } from '@servix/events';
import type { MePreferences } from '@servix/types';
import { EmailServer } from '../../../core/server-settings/email-server.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { JobQueue } from '../../../core/queue/queue.module.js';
import { Telegram, type StoredTelegram } from './telegram.js';

export type NotificationKind = 'system_alert' | 'security' | 'general';

/** Which preference (Profile › Notifications) governs each kind; security notices always go out. */
const PREF: Partial<Record<NotificationKind, keyof MePreferences>> = {
  system_alert: 'notifySystemAlerts',
};

/** How each kind looks in an email and in Telegram: its name, its icon and its colour (unless the notification brings its own). */
const LOOK: Record<NotificationKind, { label: string; icon: NoticeIcon; tone: NoticeTone }> = {
  system_alert: { label: 'System alert', icon: 'alert', tone: 'warning' },
  security: { label: 'Security notice', icon: 'security', tone: 'warning' },
  general: { label: 'Notification', icon: 'bell', tone: 'info' },
};

export interface NotifyInput {
  orgId: string;
  userIds: string[];
  kind: NotificationKind;
  title: string;
  body?: string | null;
  /** App path, e.g. /tasks?task=<id> */
  link?: string | null;
  /** false: the bell only, also for people who have email on (things that happen many times a day). */
  email?: boolean;
  /** The colour of the email and the Telegram message, when it is not the usual one of the kind (a run that failed). */
  tone?: NoticeTone;
  /** The facts of the notification as a table, for email and Telegram. With `text: null` they stand in place of the body. */
  facts?: { rows: NoticeRow[]; text?: null };
}

/**
 * Sends a notification to people: always the bell (unless they turned that
 * kind off), their Telegram when they connected one, and an email when they
 * have email on and SMTP is configured.
 * Only members of the organization are ever notified.
 */
@Injectable()
export class NotificationService {
  private readonly log = new Logger('Notifications');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobQueue,
    private readonly email: EmailServer,
    private readonly address: PanelAddress,
    private readonly telegram: Telegram,
  ) {}

  async notify(n: NotifyInput): Promise<number> {
    const ids = [...new Set(n.userIds)];
    if (!ids.length) return 0;
    const members = await this.prisma.member.findMany({ where: { organizationId: n.orgId, userId: { in: ids } }, include: { user: { select: { id: true, email: true, name: true, preferences: true } } } });
    const pref = PREF[n.kind];
    let sent = 0;
    for (const { user } of members) {
      const p = (user.preferences ?? {}) as MePreferences & { telegram?: StoredTelegram };
      if (pref && p[pref] === false) continue;
      const row = await this.prisma.notification.create({ data: { userId: user.id, organizationId: n.orgId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 2000) ?? null, link: n.link ?? null } });
      sent++;
      const base = this.address.url();
      const look = LOOK[n.kind];
      const notice: Notice = {
        icon: look.icon,
        tone: n.tone ?? look.tone,
        label: look.label,
        title: n.title,
        text: n.facts?.text === null ? null : n.body,
        rows: n.facts?.rows,
        // The address people reach Servix by, when the server knows it.
        action: { label: 'Open in Servix', url: `${base}${n.link ?? ''}` },
        footer: 'Servix · change what you receive in Profile › Notifications',
      };
      if (p.telegram?.token) void this.telegram.send(p.telegram, notice);
      if (n.email !== false && p.notifyEmail !== false && this.email.configured()) {
        await this.jobs
          .add('email.send', { to: user.email, subject: n.title, ...renderEmail(notice) })
          .then(() => this.prisma.notification.update({ where: { id: row.id }, data: { emailedAt: new Date() } }))
          .catch((e: unknown) => this.log.warn(`email for ${row.id} not queued: ${e instanceof Error ? e.message : String(e)}`));
      }
    }
    return sent;
  }

  /** Owners and admins of an organization (for alerts and security notices). */
  async admins(orgId: string): Promise<string[]> {
    const rows = await this.prisma.member.findMany({ where: { organizationId: orgId, role: { in: ['owner', 'admin'] } }, select: { userId: true } });
    return rows.map((r) => r.userId);
  }
}
