// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { EventName } from '@servix/events';
import { ANY_EVENT, type AnyEvent } from '../../../core/events/domain-event-bus.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { RequestContextStore } from '../../../core/context/request-context.js';

/** Security-relevant and destructive events are kept in the audit log. */
const AUDITED = new Set<EventName>([
  'user.signed_in',
  'user.sign_in_failed',
  'organization.created',
  'member.added',
  'member.updated',
  'member.password_reset',
  'member.removed',
  'user.data_exported',
  'api_key.created',
  'api_key.revoked',
  'organization.updated',
  'settings.updated',
  'cache.cleared',
  'backup.exported',
  'server.metrics_refreshed',
  'server.action',
  'server.action_failed',
  'security.step_up',
  'security.step_up_failed',
  'security.two_factor_enabled',
  'security.two_factor_disabled',
  'security.passkey_added',
  'security.passkey_removed',
  'ai_agent.install_started',
  'ai_agent.removed',
  'ai_agent.signed_out',
  'ai_agent.terminal_opened',
  'ai_agent.terminal_closed',
  'skills.updated',
  // What AI Chat did on the server, with the command itself: who asked, what ran, what was refused.
  'chat.command_ran',
  'chat.command_denied',
  'chat.policy_changed',
  'automation.draft_saved',
  'automation.published',
  'automation.toggled',
  'automation.run_requested',
  'automation.run_stopped',
  'automation.deleted',
  'automation.imported',
  'automation_secret.created',
  'automation_secret.updated',
  'automation_secret.deleted',
  'connect.identity_updated',
  'connect.identity_rotated',
  'connect.identity_reset',
  'connect.pairing_code_created',
  'connect.request_sent',
  'connect.request_received',
  'connect.request_cancelled',
  'connect.request_accepted',
  'connect.request_rejected',
  'connect.request_expired',
  'connect.peer_connected',
  'connect.peer_disconnected',
  'connect.peer_reconnected',
  'connect.peer_revoked',
  'connect.peer_permissions_updated',
  'connect.peer_credentials_rotated',
  'connect.auth_failed',
  'connect.protocol_incompatible',
  'connect.suspicious_attempt',
  'connect.permission_requested',
  'connect.permission_decided',
  'connect.operation_executed',
  'connect.operation_failed',
  'connect.stream_opened',
  'connect.stream_closed',
  'compute.policy_updated',
  'compute.peer_grant_updated',
  'compute.reservation_accepted',
  'compute.reservation_rejected',
  'compute.reservation_released',
  'compute.reservation_expired',
  'compute.enforcement_applied',
  'compute.enforcement_failed',
  'compute.protection_state_changed',
  'compute.diagnostic_started',
  'compute.diagnostic_completed',
  'compute.emergency_stop_activated',
  'compute.emergency_stop_cleared',
  'compute.workload_submitted',
  'compute.workload_dispatched',
  'compute.workload_stolen',
  'compute.workload_completed',
  'compute.workload_preempted',
  'compute.workload_cancelled',
  'compute.batch_submitted',
  'compute.scheduler_updated',
  'compute.overload_state_changed',
]);

@Injectable()
export class AuditWriter {
  constructor(private readonly prisma: PrismaService) {}

  @OnEvent(ANY_EVENT, { async: true, promisify: true })
  async onAny({ name, payload }: AnyEvent) {
    if (!AUDITED.has(name)) return;
    const { orgId, actor, ...rest } = payload as typeof payload & Record<string, unknown>;
    await this.prisma.auditLog.create({
      data: {
        organizationId: orgId,
        actorUserId: actor.type === 'user' ? actor.id : null,
        action: name,
        metadata: JSON.parse(JSON.stringify(rest)),
        ipAddress: RequestContextStore.get()?.ipAddress ?? null,
      },
    });
  }
}
