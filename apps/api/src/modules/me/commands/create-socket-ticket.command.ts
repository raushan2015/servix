// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SocketTicket } from '@servix/types';
import { SocketAuth } from '../../../core/auth/socket-auth.js';
import { currentContext } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';

/** POST /me/socket-ticket — a ticket that opens one WebSocket for this session (core/auth/socket-auth.ts). */
@Injectable()
export class CreateSocketTicketCommand {
  constructor(private readonly sockets: SocketAuth) {}

  async execute(): Promise<SocketTicket> {
    const { sessionId, mobileBearerSession } = currentContext();
    // The sockets are terminals and screens of the server: for a person signed in, as in the panel, not for a key.
    if (!sessionId || sessionId.startsWith('key:')) throw problem(403, 'TICKET_NEEDS_SESSION', 'Sign in to open a terminal; an API key cannot.');
    return this.sockets.issue(sessionId, mobileBearerSession === true);
  }
}
