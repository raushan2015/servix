// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { DomainEvents, EventName } from '@servix/events';
import { ANY_EVENT, type AnyEvent } from '../../../core/events/domain-event-bus.js';
import { PrismaService } from '../../../core/database/prisma.service.js';

type Line = { verb: string; message: string; targetType: string; targetId: string } | null;

/** Turns domain events into the human-readable "Recent Activity" feed. */
function describe<K extends EventName>(name: K, p: DomainEvents[K]): Line {
  const e = p as DomainEvents[EventName] & Record<string, unknown>;
  switch (name) {
    case 'user.profile_updated':
      return { verb: 'updated', message: 'Updated profile information', targetType: 'user', targetId: String(e.userId) };
    case 'user.avatar_changed':
      return { verb: 'updated', message: e.removed ? 'Removed profile picture' : 'Changed profile picture', targetType: 'user', targetId: String(e.userId) };
    case 'api_key.created':
      return { verb: 'created', message: `Created API key: ${e.name}`, targetType: 'user', targetId: String(e.userId) };
    case 'api_key.revoked':
      return { verb: 'revoked', message: `Revoked API key: ${e.name}`, targetType: 'user', targetId: String(e.userId) };
    case 'server.action':
      return { verb: String(e.action), message: String(e.detail ?? `${e.action} ${e.target}`), targetType: 'server', targetId: String(e.target).slice(0, 120) };
    case 'organization.updated':
      return { verb: 'updated', message: 'Updated workspace profile', targetType: 'organization', targetId: String(e.orgId) };
    case 'settings.updated':
      return { verb: 'updated', message: `Updated ${String(e.section)} settings`, targetType: 'organization', targetId: String(e.orgId) };
    case 'security.two_factor_enabled':
      return { verb: 'enabled', message: 'Turned on two-factor authentication', targetType: 'user', targetId: String(e.userId) };
    case 'security.two_factor_disabled':
      return { verb: 'disabled', message: 'Turned off two-factor authentication', targetType: 'user', targetId: String(e.userId) };
    case 'security.passkey_added':
      return { verb: 'added', message: `Added a passkey${e.name ? ` (${e.name})` : ''}`, targetType: 'user', targetId: String(e.userId) };
    case 'security.passkey_removed':
      return { verb: 'removed', message: 'Removed a passkey', targetType: 'user', targetId: String(e.userId) };
    case 'ai_agent.install_started':
      return { verb: e.update ? 'updated' : 'installed', message: `${e.update ? 'Updating' : 'Installing'} ${(e.tools as string[]).join(', ')} on the server`, targetType: 'ai_agent', targetId: String((e.tools as string[])[0]) };
    case 'ai_agent.removed':
      return { verb: 'removed', message: `Removed ${e.name} from the server`, targetType: 'ai_agent', targetId: String(e.tool) };
    case 'ai_agent.signed_out':
      return { verb: 'signed_out', message: `Signed ${e.name} out`, targetType: 'ai_agent', targetId: String(e.tool) };
    case 'skills.updated':
      return {
        verb: 'updated',
        message: e.scope === 'library' ? `Updated the skills from ${e.source} (${String(e.commit ?? '').slice(0, 7)})` : e.scope === 'scripts' ? `${e.allowScripts ? 'Allowed' : 'Turned off'} skill scripts` : `Changed the skills on the server (${e.count})`,
        targetType: 'organization',
        targetId: String(e.orgId),
      };
    case 'chat.command_ran':
      return { verb: 'ran', message: `AI Chat ran: ${String(e.command).slice(0, 200)}${Number(e.exitCode) === 0 ? '' : ` (exit ${e.exitCode})`}`, targetType: 'chat', targetId: String(e.chatId) };
    case 'chat.command_denied':
      return { verb: 'denied', message: `Refused a command of AI Chat: ${String(e.command).slice(0, 200)}`, targetType: 'chat', targetId: String(e.chatId) };
    case 'chat.policy_changed':
      return { verb: 'updated', message: `Changed what AI Chat may do without asking (${String(e.policy).replace(/_/g, ' ')})`, targetType: 'organization', targetId: String(e.orgId) };
    default:
      return null; // e.g. user.signed_in: not part of the feed
  }
}

@Injectable()
export class ActivityWriter {
  constructor(private readonly prisma: PrismaService) {}

  @OnEvent(ANY_EVENT, { async: true, promisify: true })
  async onAny({ name, payload }: AnyEvent) {
    const line = describe(name, payload);
    if (!line) return;
    await this.prisma.activity.create({
      data: {
        organizationId: payload.orgId,
        actorType: payload.actor.type,
        actorId: payload.actor.id,
        actorName: payload.actor.name,
        ...line,
      },
    });
  }
}
