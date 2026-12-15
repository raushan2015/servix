// Author: RAUSHAN KUMAR CHAUDHARY
import { cliTool } from '@servix/ai';
import type { Area } from '@servix/permissions';
import type { ConnectScope } from '@servix/types';
import { badRequest } from '../../../core/errors/problem.js';

export type ConnectStreamType = 'terminal' | 'container_shell' | 'vm_console';

const TMUX_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/;
const CONTAINER_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
const CONTAINER_USER_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,31}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,31})?$/;
const VM_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/;

export const STREAM_TICKET_TTL_SECONDS = 30;
export const MAX_STREAMS_PER_PEER = 16;

export interface ResolvedStreamRequest {
  streamType: ConnectStreamType;
  scope: ConnectScope;
  stepUp: boolean;
  area?: Area;
  normalizedParams: Record<string, string>;
  targetResource: string;
}

/**
 * Single source of truth mapping a peer stream type + parameters to its required permission scope,
 * step-up requirement, validated parameters, and audit target label.
 */
export function resolveAndValidateStreamRequest(
  streamType: ConnectStreamType,
  params: Record<string, string>,
): ResolvedStreamRequest {
  if (streamType === 'terminal') {
    const asked = params.mode ?? 'shell';
    const mode = asked === 'tmux' || asked === 'login' || asked === 'tool' ? asked : 'shell';
    const normalizedParams: Record<string, string> = { mode };

    if (mode === 'tmux') {
      const session = params.session ?? '';
      if (!TMUX_RE.test(session)) {
        throw badRequest('VALIDATION_FAILED', 'Invalid tmux session name');
      }
      normalizedParams.session = session;
      return {
        streamType,
        scope: 'terminal:access',
        stepUp: false,
        normalizedParams,
        targetResource: `tmux:${session}`,
      };
    }

    if (mode === 'login' || mode === 'tool') {
      const tool = params.tool ?? '';
      if (!tool || !cliTool(tool)) {
        throw badRequest('VALIDATION_FAILED', 'Unknown AI agent CLI tool');
      }
      normalizedParams.tool = tool;
      return {
        streamType,
        scope: 'ai:agents',
        stepUp: false,
        normalizedParams,
        targetResource: `${mode}:${tool}`,
      };
    }

    return {
      streamType,
      scope: 'terminal:access',
      stepUp: false,
      normalizedParams,
      targetResource: 'host-shell',
    };
  }

  if (streamType === 'container_shell') {
    const id = params.id ?? '';
    const user = params.user ?? '';
    if (!CONTAINER_RE.test(id) || (user && !CONTAINER_USER_RE.test(user))) {
      throw badRequest('VALIDATION_FAILED', 'Invalid container shell identifier or user');
    }
    const normalizedParams: Record<string, string> = { id };
    if (user) normalizedParams.user = user;
    if (params.name) normalizedParams.name = params.name.slice(0, 128);
    return {
      streamType,
      scope: 'docker:console',
      stepUp: true,
      area: 'docker',
      normalizedParams,
      targetResource: params.name?.slice(0, 128) || id,
    };
  }

  const name = params.name ?? '';
  if (!VM_RE.test(name)) {
    throw badRequest('VALIDATION_FAILED', 'Invalid virtual machine name');
  }
  return {
    streamType: 'vm_console',
    scope: 'vms:console',
    stepUp: false,
    area: 'vms',
    normalizedParams: { name },
    targetResource: name,
  };
}

/** Maps a verified stream payload to the destination Host Agent Unix socket path and query. */
export function buildHostAgentStreamPath(
  streamType: ConnectStreamType,
  params: Record<string, string>,
  cols: string,
  rows: string,
): string {
  if (streamType === 'terminal') {
    const q = new URLSearchParams({
      mode: params.mode ?? 'shell',
      ...(params.session ? { session: params.session } : {}),
      ...(params.tool ? { tool: params.tool } : {}),
      cols,
      rows,
    });
    return `/v1/runtime/terminal?${q}`;
  }
  if (streamType === 'container_shell') {
    const q = new URLSearchParams({
      id: params.id!,
      cols,
      rows,
      ...(params.user ? { user: params.user } : {}),
    });
    return `/v1/docker/container/shell?${q}`;
  }
  return `/v1/vms/console?${new URLSearchParams({ name: params.name! })}`;
}
