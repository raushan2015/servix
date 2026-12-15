// Author: RAUSHAN KUMAR CHAUDHARY
import { hostname, networkInterfaces } from 'node:os';
import { Inject, Injectable } from '@nestjs/common';
import type { PanelAddressSettings } from '@servix/types';
import type { PanelAddressInput } from '@servix/validation';
import { ENV, type Env } from '../../config/env.js';
import { ServerSettings } from './server-settings.js';

const KEY = 'panel-address';
interface Stored {
  url: string;
  extraOrigins: string[];
}
const LIVE_FOR_MS = 30_000;
const clean = (list: string[]) => [...new Set(list.map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean))];

/**
 * The address people open the panel at, and every address sign-in is accepted from. Entered under
 * Settings › General; until then it is what the installer wrote (WEB_URL). The server's own addresses are
 * always accepted, so a wrong entry cannot lock everyone out: those in the settings file, and — on a native
 * install, which names WEB_PORT — every address the server has right now on the panel's port, so a LAN or
 * Tailscale address gained after the install works too.
 */
@Injectable()
export class PanelAddress {
  constructor(
    private readonly settings: ServerSettings,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private live: { at: number; origins: string[] } | undefined;

  private stored(): Stored | undefined {
    return this.settings.get<Stored>(KEY);
  }

  private fileOrigins(): string[] {
    return clean([this.env.WEB_URL, this.env.BETTER_AUTH_URL, ...this.env.TRUSTED_ORIGINS.split(','), ...this.liveOrigins()]);
  }

  /** The server's own addresses as they are now (read again every 30 seconds), on the panel's port only. */
  private liveOrigins(): string[] {
    const port = this.env.WEB_PORT;
    if (!port) return [];
    if (this.live && Date.now() - this.live.at < LIVE_FOR_MS) return this.live.origins;
    const hosts: string[] = [];
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (a.internal) continue;
        if (a.family === 'IPv4') hosts.push(a.address);
        else if (!a.address.toLowerCase().startsWith('fe80')) hosts.push(`[${a.address}]`);
      }
    }
    const name = hostname();
    if (name) hosts.push(name);
    const origins = [...new Set(hosts)].map((h) => `http://${h}:${port}`);
    this.live = { at: Date.now(), origins };
    return origins;
  }

  /** For links in emails and messages. No trailing slash. */
  url(): string {
    return (this.stored()?.url || this.env.PUBLIC_URL || this.env.WEB_URL).replace(/\/+$/, '');
  }

  /** What sign-in itself is built on. */
  authUrl(): string {
    return (this.stored()?.url || this.env.BETTER_AUTH_URL).replace(/\/+$/, '');
  }

  /** Every origin a browser may sign in or open a terminal from. */
  origins(): string[] {
    const s = this.stored();
    return clean([...(s ? [s.url, ...s.extraOrigins] : []), ...this.fileOrigins()]);
  }

  view(): PanelAddressSettings {
    const s = this.stored();
    const own = this.fileOrigins();
    return { url: this.url(), extraOrigins: (s?.extraOrigins ?? []).filter((o) => !own.includes(o)), serverOrigins: own, setHere: !!s };
  }

  async save(input: PanelAddressInput): Promise<PanelAddressSettings> {
    const url = input.url.replace(/\/+$/, '');
    await this.settings.set(KEY, { url, extraOrigins: clean(input.extraOrigins).filter((o) => o !== url) } satisfies Stored);
    return this.view();
  }
}
