// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { APP_ORIGIN } from '@servix/auth';
import type { Request } from 'express';
import { problem } from '../errors/problem.js';
import { PanelAddress } from '../server-settings/panel-address.js';

/**
 * A browser says which page a request comes from (Origin). One that changes something is taken only from the
 * panel's own addresses: the session cookie travels with requests from any page of the same host — another
 * program's page on another port of this server included. Programs that are not browsers (a script with an
 * API key, the installer) send no Origin and are not affected; the phone apps send none or APP_ORIGIN, which no
 * browser page can.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly address: PanelAddress) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
    const origin = req.header('origin');
    if (!origin || origin === APP_ORIGIN || this.address.origins().includes(origin.replace(/\/+$/, ''))) return true;
    throw problem(403, 'FORBIDDEN_ORIGIN', 'This request comes from a page that is not the panel. Open the panel at one of its own addresses (Settings › General).');
  }
}
