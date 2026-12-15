// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { AutomationCompletionEvent, AutomationNotificationChannel } from '@servix/types';
import { PrismaService } from '../../../../../core/database/prisma.service.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { NotificationService } from '../../../../notifications/shared/notification-service.js';
import { evaluateNotificationRule } from '../shared/notification-evaluator.js';

/**
 * Durable host-to-API outbox bridge: polls host-agent completion events using
 * a persisted PostgreSQL cursor (`AutomationEventCursor`) so notifications
 * survive API restarts without dropping or duplicating deliveries.
 */
@Injectable()
export class AutomationEventPoller implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('AutomationNotifications');
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agent: HostAgentClient,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || !this.agent.configured) return;
    this.timer = setInterval(() => void this.tick().catch(() => undefined), 15_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<number> {
    if (this.polling || !this.agent.configured) return 0;
    this.polling = true;
    try {
      const hostOrg = await this.prisma.organization.findFirst({ where: { hostOwner: true }, select: { id: true } });
      if (!hostOrg) return 0;

      const cursor = await this.prisma.automationEventCursor.findUnique({ where: { id: 'host' } });
      const afterSeq = cursor?.lastSeq ?? 0;
      const events = await this.agent.get<AutomationCompletionEvent[]>(
        `/v1/automations/events?after=${afterSeq}&limit=100`,
      );
      if (!events.length) return 0;

      let maxSeq = afterSeq;
      let processed = 0;

      for (const evt of events) {
        if (evt.seq > maxSeq) maxSeq = evt.seq;
        await this.processEvent(hostOrg.id, evt);
        processed++;
      }

      await this.prisma.automationEventCursor.upsert({
        where: { id: 'host' },
        create: { id: 'host', lastSeq: maxSeq },
        update: { lastSeq: maxSeq },
      });
      return processed;
    } catch (e) {
      this.log.debug(`event poll skipped: ${e instanceof Error ? e.message : String(e)}`);
      return 0;
    } finally {
      this.polling = false;
    }
  }

  private async processEvent(orgId: string, evt: AutomationCompletionEvent): Promise<void> {
    const rule = await this.prisma.automationNotificationRule.findUnique({
      where: { organizationId_automationId: { organizationId: orgId, automationId: evt.automationId } },
    });
    if (!rule) return;

    const now = new Date();
    const evalRes = evaluateNotificationRule(
      {
        enabled: rule.enabled,
        onFailure: rule.onFailure,
        onTimeout: rule.onTimeout,
        onSuccess: rule.onSuccess,
        onRecovery: rule.onRecovery,
        consecutiveFailures: rule.consecutiveFailures,
        cooldownMin: rule.cooldownMin,
        quietHoursStart: rule.quietHoursStart,
        quietHoursEnd: rule.quietHoursEnd,
        channels: rule.channels as AutomationNotificationChannel[],
        failureStreak: rule.failureStreak,
        lastNotifiedAt: rule.lastNotifiedAt,
        lastStatus: rule.lastStatus,
      },
      evt,
      now,
    );

    await this.prisma.automationNotificationRule.update({
      where: { id: rule.id },
      data: {
        failureStreak: evalRes.nextFailureStreak,
        lastStatus: evt.status,
        ...(evalRes.shouldNotify ? { lastNotifiedAt: now } : {}),
      },
    });

    if (!evalRes.shouldNotify) return;

    const admins = await this.notifications.admins(orgId);
    const channels = new Set(rule.channels);
    const tone =
      evalRes.reason === 'recovery' || evalRes.reason === 'success'
        ? 'success'
        : evalRes.reason === 'timeout'
          ? 'warning'
          : 'danger';
    const title =
      evalRes.reason === 'recovery'
        ? `Automation recovered: ${evt.automationName}`
        : evalRes.reason === 'success'
          ? `Automation succeeded: ${evt.automationName}`
          : `Automation ${evt.status.replace('_', ' ')}: ${evt.automationName}`;

    // Deliberately omit raw log text and secrets from notification bodies.
    await this.notifications.notify({
      orgId,
      userIds: admins,
      kind: 'system_alert',
      title,
      body: `Trigger: ${evt.trigger} · Status: ${evt.status}${evt.exitCode !== null ? ` (exit ${evt.exitCode})` : ''}${evt.reason ? ` · ${evt.reason}` : ''}`,
      link: `/settings/automation?id=${encodeURIComponent(evt.automationId)}&run=${encodeURIComponent(evt.runId)}`,
      email: channels.has('email'),
      tone,
      facts: {
        rows: [
          { label: 'Automation', value: evt.automationName },
          { label: 'Status', value: evt.status, tone },
          { label: 'Trigger', value: evt.trigger },
          { label: 'Exit code', value: evt.exitCode !== null ? String(evt.exitCode) : '—' },
          { label: 'Duration', value: evt.durationSec !== null ? `${evt.durationSec}s` : '—' },
        ],
      },
    });
  }
}
