// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { UpdateStatus } from '@servix/types';
import { APP_VERSION } from '../../../core/app-version.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { isNewer } from './versions.js';

const GITHUB_REPO = (process.env.SERVIX_GITHUB_REPO ?? 'raushan2015/servix').replace(/^\/+|\/+$/g, '');
const UPDATE_URL = process.env.SERVIX_UPDATE_URL?.replace(/\/+$/, '') || '';
const RELEASE = /^v?\d+\.\d+\.\d+[\w.-]*$/;

/**
 * Whether GitHub Releases has a newer version of the panel: queries the latest release tag and publication
 * date on GitHub (or a custom SERVIX_UPDATE_URL mirror). Asked when the panel starts, every six hours, and
 * when someone chooses Check for Updates. Installing it is POST /updates/install (the server agent runs `sudo servix update`).
 */
@Injectable()
export class UpdateChecker implements OnApplicationBootstrap, OnModuleDestroy {
  private latest: string | null = null;
  private releasedAt: string | null = null;
  private checkedAt: string | null = null;
  private timer?: NodeJS.Timeout;
  private asking?: Promise<void>;

  constructor(private readonly agent: HostAgentClient) {}

  onApplicationBootstrap() {
    void this.check();
    this.timer = setInterval(() => void this.check(), 6 * 60 * 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Ask GitHub Releases now. Never throws: a server without internet keeps what it knew. */
  check(): Promise<void> {
    this.asking ??= this.ask()
      .catch(() => undefined)
      .finally(() => (this.asking = undefined));
    return this.asking;
  }

  private async ask() {
    // The tests never talk to the real service.
    if (process.env.NODE_ENV === 'test') return;
    if (UPDATE_URL) {
      const read = async (file: string) => {
        const res = await fetch(`${UPDATE_URL}/downloads/${file}`, { signal: AbortSignal.timeout(6000) });
        return res.ok ? (await res.text()).trim().split('\n')[0]!.trim() : '';
      };
      const version = await read('VERSION');
      if (!RELEASE.test(version)) return;
      const released = new Date(await read('RELEASED').catch(() => ''));
      this.latest = version;
      this.releasedAt = Number.isNaN(released.getTime()) ? null : released.toISOString();
      this.checkedAt = new Date().toISOString();
      return;
    }

    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'servix-panel' },
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    if (res?.ok) {
      const data = (await res.json().catch(() => null)) as { tag_name?: string; published_at?: string } | null;
      const version = data?.tag_name?.trim() ?? '';
      if (!RELEASE.test(version)) return;
      const released = data?.published_at ? new Date(data.published_at) : null;
      this.latest = version;
      this.releasedAt = released && !Number.isNaN(released.getTime()) ? released.toISOString() : null;
      this.checkedAt = new Date().toISOString();
      return;
    }

    // Fallback when unauthenticated GitHub API requests are rate-limited: follow /releases/latest redirect.
    const web = await fetch(`https://github.com/${GITHUB_REPO}/releases/latest`, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
    }).catch(() => null);
    const tag = web?.ok ? /\/releases\/tag\/([^/?#]+)/.exec(web.url)?.[1] : undefined;
    if (!tag || !RELEASE.test(tag)) return;
    this.latest = tag;
    this.releasedAt = null;
    this.checkedAt = new Date().toISOString();
  }

  async status(): Promise<UpdateStatus> {
    return {
      current: APP_VERSION,
      latest: this.latest,
      releasedAt: this.releasedAt,
      available: !!this.latest && isNewer(this.latest, APP_VERSION),
      checkedAt: this.checkedAt,
      canInstall: this.agent.configured,
    };
  }
}
