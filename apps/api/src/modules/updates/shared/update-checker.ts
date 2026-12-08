import { Injectable, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import type { UpdateStatus } from '@servix/types';
import { APP_VERSION } from '../../../core/app-version.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { isNewer } from './versions.js';

const UPDATE_SERVICE = (process.env.SERVIX_UPDATE_URL ?? 'https://techshan.app').replace(/\/+$/, '');
const RELEASE = /^v?\d+\.\d+\.\d+[\w.-]*$/;

/**
 * Whether techshan.app has a newer version of the panel: it reads the number and the date of the newest
 * release (the same two files `servix update` reads). Asked when the panel starts, every six hours, and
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

  /** Ask techshan.app now. Never throws: a server without internet keeps what it knew. */
  check(): Promise<void> {
    this.asking ??= this.ask()
      .catch(() => undefined)
      .finally(() => (this.asking = undefined));
    return this.asking;
  }

  private async ask() {
    // The tests never talk to the real service.
    if (process.env.NODE_ENV === 'test') return;
    const read = async (file: string) => {
      const res = await fetch(`${UPDATE_SERVICE}/downloads/${file}`, { signal: AbortSignal.timeout(6000) });
      return res.ok ? (await res.text()).trim().split('\n')[0]!.trim() : '';
    };
    const version = await read('VERSION');
    if (!RELEASE.test(version)) return;
    const released = new Date(await read('RELEASED').catch(() => ''));
    this.latest = version;
    this.releasedAt = Number.isNaN(released.getTime()) ? null : released.toISOString();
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
