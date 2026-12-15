// Author: RAUSHAN KUMAR CHAUDHARY
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Actor } from '@servix/events';
import type { Role } from '@servix/permissions';

/**
 * Per-request context (docs/BACKEND-ARCHITECTURE.md §3), available anywhere in
 * the call stack without passing it around. Background jobs create one too.
 */
export interface RequestContext {
  requestId: string;
  userId?: string;
  /** The sign-in session (or API key) the request came in on. */
  sessionId?: string;
  userName?: string;
  email?: string;
  organizationId?: string;
  /** Organization timezone (IANA). */
  timezone?: string;
  role?: Role;
  /** The parts of My Server an operator or a viewer was given (administrators open all of it). */
  areas?: string[];
  /** The organization owns the server Servix runs on (host permissions apply). */
  hostOwner?: boolean;
  /** The request came with an API key that only looks ("read"): GET requests, and nothing an administrator's permission guards. */
  readOnlyKey?: boolean;
  /** Authenticated via a mobile app Bearer session token (personal device; password step-up is waived). */
  mobileBearerSession?: boolean;
  /** Verified remote Servix Connect step-up window passed by an authenticated peer origin. */
  remoteStepUpUntil?: Date;
  /** Set when executing a delegated Servix Connect Phase 2 operation on behalf of a trusted peer. */
  delegatedFromPeerId?: string;
  originActor?: { userId: string; email: string; name: string };
  ipAddress?: string | null;
}

/** Context after AuthGuard has run. */
export type AuthedContext = Required<Omit<RequestContext, 'ipAddress' | 'mobileBearerSession'>> & Pick<RequestContext, 'ipAddress' | 'mobileBearerSession'>;

const storage = new AsyncLocalStorage<RequestContext>();

export const RequestContextStore = {
  run<T>(ctx: RequestContext, fn: () => T): T {
    return storage.run(ctx, fn);
  },
  get(): RequestContext | undefined {
    return storage.getStore();
  },
};

export function currentContext(): RequestContext {
  const ctx = storage.getStore();
  if (!ctx) throw new Error('No request context — run inside RequestContextStore.run()');
  return ctx;
}

export function currentOrgId(): string {
  const id = storage.getStore()?.organizationId;
  if (!id) throw new Error('No organization in request context');
  return id;
}

/** Organization timezone, UTC when unknown. */
export function currentTimezone(): string {
  return storage.getStore()?.timezone ?? 'UTC';
}

export function currentActor(): Actor {
  const ctx = storage.getStore();
  return ctx?.userId
    ? { type: 'user', id: ctx.userId, name: ctx.userName ?? 'User' }
    : { type: 'system', id: null, name: 'System' };
}
