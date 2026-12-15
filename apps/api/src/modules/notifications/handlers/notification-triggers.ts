// Author: RAUSHAN KUMAR CHAUDHARY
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
      case 'connect.request_received':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          title: `Connection request from ${e.peerName}`,
          body: `${e.peerAddress} requested to connect via Servix Connect. Review its fingerprint and approve or reject in Settings › Servix Connect.`,
          link: '/settings/servix-connect?tab=requests',
          tone: 'info',
          facts: {
            text: null,
            rows: [
              { label: 'Server', value: e.peerName },
              { label: 'Address', value: e.peerAddress },
              { label: 'Admin Verified', value: e.adminVerified ? 'Yes' : 'Pairing code' },
            ],
          },
        });
        return;
      case 'connect.request_accepted':
      case 'connect.peer_connected':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'general',
          email: false,
          title: `Servix Connect: ${e.peerName} connected`,
          body: `${e.peerName} is now a trusted peer server.`,
          link: '/settings/servix-connect',
        });
        return;
      case 'connect.request_rejected':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'general',
          email: false,
          title: `Servix Connect: ${e.peerName} rejected the request`,
          body: `Your connection request to ${e.peerName} was rejected.`,
          link: '/settings/servix-connect?tab=requests',
        });
        return;
      case 'connect.peer_disconnected':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'system_alert',
          email: false,
          title: `Servix Connect: ${e.peerName} offline`,
          body: e.reason || 'Peer stopped responding to health checks.',
          link: '/settings/servix-connect',
        });
        return;
      case 'connect.auth_failed':
      case 'connect.suspicious_attempt':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          title: name === 'connect.suspicious_attempt' ? 'Servix Connect: suspicious connection attempt blocked' : `Servix Connect: authentication failed (${e.peerName})`,
          body: e.reason,
          link: '/settings/servix-connect?tab=history',
          tone: 'danger',
        });
        return;
      case 'connect.peer_revoked':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          email: false,
          title: `Servix Connect: ${e.peerName} revoked`,
          body: e.reason || 'Trust relationship was revoked.',
          link: '/settings/servix-connect',
        });
        return;
      case 'connect.protocol_incompatible':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'system_alert',
          email: false,
          title: `Servix Connect: ${e.peerName} protocol incompatible (${e.peerVersion})`,
          body: 'Update Servix on both servers to restore full compatibility.',
          link: '/settings/servix-connect',
        });
        return;
      case 'connect.permission_requested':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          title: `Permission request from ${e.peerName}`,
          body: `${e.peerName} requested ${e.requestedAccessLevel} (${(e.requestedScopes as string[]).length} permissions). Review and approve or reject in Settings › Servix Connect.`,
          link: '/settings/servix-connect?tab=requests',
          tone: 'warning',
        });
        return;
      case 'connect.permission_decided':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          email: false,
          title: `Servix Connect: ${e.peerName} ${e.status === 'rejected' ? 'rejected' : 'updated'} permissions`,
          body:
            e.status === 'rejected'
              ? `Permission upgrade request for ${e.peerName} was rejected.`
              : `Granted ${(e.grantedScopes as string[]).length} permission scopes for ${e.peerName}.`,
          link: '/settings/servix-connect',
          tone: e.status === 'rejected' ? 'warning' : 'info',
        });
        return;
      case 'compute.emergency_stop_activated':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'security',
          title: 'Servix Compute: Emergency stop activated',
          body: `${e.reason} (terminated ${e.terminatedCount} active diagnostic workload(s)).`,
          link: '/compute/protection',
          tone: 'danger',
        });
        return;
      case 'compute.protection_state_changed':
        if (e.nextState === 'critical' || e.nextState === 'emergency_stop') {
          await this.notifications.notify({
            orgId: e.orgId,
            userIds: await this.notifications.admins(e.orgId),
            kind: 'system_alert',
            title: `Servix Compute protection: ${cap(e.nextState)}`,
            body: e.detail,
            link: '/compute/protection',
            tone: 'danger',
          });
        }
        return;
      case 'compute.workload_preempted':
        await this.notifications.notify({
          orgId: e.orgId,
          userIds: await this.notifications.admins(e.orgId),
          kind: 'system_alert',
          title: 'Servix Compute: Workload preempted for host protection',
          body: `${e.reason} (workload ${e.workloadId}).`,
          link: '/compute/workloads',
          tone: 'warning',
        });
        return;
      default:
        return;
    }
  }
}
