// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import { arch as osArch, cpus as osCpus, hostname as osHostname, platform as osPlatform, release as osRelease, totalmem, uptime } from 'node:os';
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { SystemInfo, TechshanAccountStatus, TechshanConnectUrl } from '@servix/types';
import { ENV, type Env } from '../../../config/env.js';
import { APP_VERSION } from '../../../core/app-version.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { problem } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { PanelAddress } from '../../../core/server-settings/panel-address.js';
import { ServerSettings } from '../../../core/server-settings/server-settings.js';

const SETTING_LINK_KEY = 'techshan-account';
const SETTING_ID_KEY = 'techshan-server-id';
const SERVER_ID_RE = /^TS(-[0-9A-F]{4}){5}$/;
const STATE_TTL_MS = 10 * 60_000;
const CHECKIN_INTERVAL_MS = 5 * 60_000;

function sanitizeAccountName(rawName: string | undefined, email: string): string {
  const trimmed = rawName?.trim() ?? '';
  return trimmed && trimmed.toLowerCase() !== email.trim().toLowerCase() ? trimmed : '';
}

interface StoredLink {
  email: string;
  name: string;
  syncToken: string;
  panelUrl: string;
  linkedAt: string;
  lastSyncedAt: string | null;
}

interface StoredServerId {
  serverId: string;
}

interface PendingConnect {
  returnOrigin: string;
  panelUrl: string;
  expiresAt: number;
}

function formatServerId(hex20: string): string {
  const clean = hex20.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 20).padEnd(20, '0');
  return `TS-${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 16)}-${clean.slice(16, 20)}`;
}

function normalizeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return `${url.origin}${url.pathname === '/' ? '' : url.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function normalizeOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Manages linking this Servix panel with the owner's techshan.app account for mobile server sync. */
@Injectable()
export class TechshanLinkService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(TechshanLinkService.name);
  private readonly pending = new Map<string, PendingConnect>();
  private timer?: NodeJS.Timeout;
  private cachedServerId?: string;

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly settings: ServerSettings,
    private readonly panelAddress: PanelAddress,
    private readonly agent: HostAgentClient,
  ) {
    this.settings.onChange((key) => {
      if (key === 'panel-address') void this.syncQuietly();
    });
  }

  onApplicationBootstrap() {
    if (this.env.NODE_ENV === 'test') return;
    void this.syncQuietly();
    this.timer = setInterval(() => void this.syncQuietly(), CHECKIN_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  techshanUrl(): string {
    return (this.env.TECHSHAN_URL || 'https://techshan.app').replace(/\/+$/, '');
  }

  async serverId(): Promise<string> {
    if (this.cachedServerId && SERVER_ID_RE.test(this.cachedServerId)) return this.cachedServerId;
    await this.settings.ready();
    const saved = this.settings.get<StoredServerId>(SETTING_ID_KEY);
    if (saved?.serverId && SERVER_ID_RE.test(saved.serverId)) {
      this.cachedServerId = saved.serverId;
      return saved.serverId;
    }

    let id: string | undefined;
    if (this.agent.configured) {
      const info = await this.agent.get<SystemInfo>('/v1/system/info', 3000).catch(() => null);
      if (info?.machineId) {
        const digest = createHash('sha256').update(`servix-server-id:${info.machineId}`).digest('hex');
        id = formatServerId(digest);
      }
    }
    id ??= formatServerId(randomBytes(10).toString('hex'));
    await this.settings.set(SETTING_ID_KEY, { serverId: id } satisfies StoredServerId);
    this.cachedServerId = id;
    return id;
  }

  private async storedLink(): Promise<{ email: string; name: string; syncToken: string; panelUrl: string; linkedAt: string; lastSyncedAt: string | null } | null> {
    await this.settings.ready();
    const saved = this.settings.get<StoredLink>(SETTING_LINK_KEY);
    if (!saved?.email || !saved?.syncToken) return null;
    const syncToken = this.settings.open(saved.syncToken);
    if (!syncToken) return null;
    return { ...saved, syncToken };
  }

  private effectivePanelUrl(storedPanelUrl?: string): string {
    const view = this.panelAddress.view();
    if (view.setHere && view.url) return view.url;
    return normalizeHttpUrl(storedPanelUrl) || view.url;
  }

  async status(canManage: boolean): Promise<TechshanAccountStatus> {
    // A server link belongs to the host. Other users only need the website address.
    if (!canManage) {
      return {
        canManage, techshanUrl: this.techshanUrl(), connected: false, email: null, name: null,
        serverId: '', panelUrl: '', linkedAt: null, lastSyncedAt: null,
      };
    }
    const [serverId, link] = await Promise.all([this.serverId(), this.storedLink()]);
    const cleanName = link ? sanitizeAccountName(link.name, link.email) : '';
    return {
      connected: !!link,
      email: link?.email ?? null,
      name: cleanName || null,
      serverId,
      panelUrl: link ? this.effectivePanelUrl(link.panelUrl) : this.panelAddress.url(),
      linkedAt: link?.linkedAt ?? null,
      lastSyncedAt: link?.lastSyncedAt ?? null,
      techshanUrl: this.techshanUrl(),
      canManage,
    };
  }

  private async panelName(): Promise<string> {
    const org = await this.prisma.organization.findFirst({ where: { hostOwner: true }, select: { name: true } })
      ?? await this.prisma.organization.findFirst({ select: { name: true } });
    return (org?.name || osHostname() || 'Servix').slice(0, 60);
  }

  private async telemetry() {
    const sys = this.agent.configured
      ? await this.agent.get<SystemInfo>('/v1/system/info', 3000).catch(() => null)
      : null;
    return {
      version: APP_VERSION,
      os: sys?.osName || `${osPlatform()} ${osRelease()}`.slice(0, 128),
      hostname: sys?.hostname || osHostname().slice(0, 128),
      arch: sys?.arch || osArch(),
      cpus: osCpus().length,
      memoryMb: Math.round(totalmem() / 1_048_576),
      uptimeSeconds: sys?.uptimeSeconds ?? Math.floor(uptime()),
    };
  }

  private prunePending() {
    const now = Date.now();
    for (const [k, v] of this.pending) {
      if (v.expiresAt <= now) this.pending.delete(k);
    }
  }

  async startConnect(input: { panelUrl?: string; returnOrigin?: string }): Promise<TechshanConnectUrl> {
    this.prunePending();
    const defaultOrigin = normalizeOrigin(this.panelAddress.url()) ?? 'http://localhost:3210';
    const returnOrigin = normalizeOrigin(input.returnOrigin) ?? defaultOrigin;
    const view = this.panelAddress.view();
    const panelUrl = normalizeHttpUrl(input.panelUrl)
      ?? (view.setHere ? view.url : returnOrigin)
      ?? defaultOrigin;

    const state = randomBytes(24).toString('base64url');
    this.pending.set(state, { returnOrigin, panelUrl, expiresAt: Date.now() + STATE_TTL_MS });

    const [serverId, name] = await Promise.all([this.serverId(), this.panelName()]);
    const callbackUrl = `${returnOrigin}/api/v1/me/techshan-account/callback`;
    const qs = new URLSearchParams({
      server: serverId,
      return: callbackUrl,
      state,
      panelUrl,
      name,
    });
    return { url: `${this.techshanUrl()}/connect?${qs.toString()}` };
  }

  async completeCallback(code?: string, state?: string): Promise<{ redirectTo: string }> {
    this.prunePending();
    const fallbackOrigin = normalizeOrigin(this.panelAddress.url()) ?? '';
    const pending = state ? this.pending.get(state) : undefined;
    if (state) this.pending.delete(state);
    const base = pending?.returnOrigin ?? fallbackOrigin;
    const failRedirect = `${base}/settings/about-license?techshan=error`;

    if (!pending || !code) return { redirectTo: failRedirect };

    try {
      const [serverId, name, tele] = await Promise.all([this.serverId(), this.panelName(), this.telemetry()]);
      const res = await fetch(`${this.techshanUrl()}/api/connect/exchange`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code,
          serverId,
          panelUrl: pending.panelUrl,
          name,
          ...tele,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return { redirectTo: failRedirect };
      const data = (await res.json()) as {
        account?: { email?: string; name?: string };
        server?: { panelUrl?: string };
        syncToken?: string;
      };
      if (!data.account?.email || !data.syncToken) return { redirectTo: failRedirect };

      const now = new Date().toISOString();
      await this.settings.set(SETTING_LINK_KEY, {
        email: data.account.email,
        name: sanitizeAccountName(data.account.name, data.account.email),
        syncToken: this.settings.seal(data.syncToken),
        panelUrl: normalizeHttpUrl(data.server?.panelUrl) || pending.panelUrl,
        linkedAt: now,
        lastSyncedAt: now,
      } satisfies StoredLink);

      return { redirectTo: `${base}/settings/about-license?techshan=connected` };
    } catch (e) {
      this.log.warn(`techshan.app connect exchange failed: ${e instanceof Error ? e.message : String(e)}`);
      return { redirectTo: failRedirect };
    }
  }

  async syncNow(canManage: boolean): Promise<TechshanAccountStatus> {
    const link = await this.storedLink();
    if (!link) throw problem(409, 'TECHSHAN_NOT_CONNECTED', 'This panel is not linked to a techshan.app account.');

    const tele = await this.telemetry();
    const panelUrl = this.effectivePanelUrl(link.panelUrl);
    let res: Response;
    try {
      res = await fetch(`${this.techshanUrl()}/api/servers/checkin`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${link.syncToken}`,
        },
        body: JSON.stringify({ panelUrl, ...tele }),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw problem(502, 'TECHSHAN_UNREACHABLE', 'techshan.app could not be reached. Try again later.');
    }

    if (res.status === 401) {
      await this.settings.set(SETTING_LINK_KEY, null);
      throw problem(409, 'TECHSHAN_LINK_REVOKED', 'techshan.app unlinked this server. Sign in again to reconnect.');
    }
    if (!res.ok) {
      throw problem(502, 'TECHSHAN_SYNC_FAILED', `techshan.app rejected the sync request (${res.status}).`);
    }

    const body = (await res.json().catch(() => null)) as { account?: { email?: string; name?: string } } | null;
    const saved = this.settings.get<StoredLink>(SETTING_LINK_KEY);
    if (saved) {
      const nextEmail = body?.account?.email || saved.email;
      const nextName =
        body?.account?.name !== undefined
          ? sanitizeAccountName(body.account.name, nextEmail)
          : sanitizeAccountName(saved.name, nextEmail);
      await this.settings.set(SETTING_LINK_KEY, {
        ...saved,
        email: nextEmail,
        name: nextName,
        panelUrl,
        lastSyncedAt: new Date().toISOString(),
      } satisfies StoredLink);
    }
    return this.status(canManage);
  }

  async syncQuietly(): Promise<void> {
    try {
      const link = await this.storedLink();
      if (!link) return;
      await this.syncNow(false);
    } catch (e) {
      this.log.debug(`techshan.app periodic sync skipped: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async disconnect(): Promise<{ ok: true }> {
    const link = await this.storedLink();
    if (link) {
      await fetch(`${this.techshanUrl()}/api/servers/link`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${link.syncToken}` },
        signal: AbortSignal.timeout(5_000),
      }).catch(() => null);
    }
    await this.settings.set(SETTING_LINK_KEY, null);
    return { ok: true };
  }
}
