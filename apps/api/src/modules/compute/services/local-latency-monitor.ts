// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable, Logger } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

@Injectable()
export class LocalLatencyMonitor {
  private readonly windows = new Map<string, number[]>();
  private nextReport = 0;

  constructor(private readonly agent: HostAgentClient) {}

  // The agent controls the recovery interval. Repeated reports can extend it,
  // but a single outlier or failures spread across services cannot trigger it.
  record(key: string, status: number, ms: number, budgetMs: number, now = performance.now()) {
    if (!Number.isFinite(budgetMs) || budgetMs <= 0) return;
    const window = this.windows.get(key) ?? [];
    if (!window.length && this.windows.size >= 256) this.windows.delete(this.windows.keys().next().value!);
    this.windows.set(key, window);
    window.push(status >= 500 || ms > budgetMs ? now : -Infinity);
    if (window.length > 10) window.shift();
    if (now < this.nextReport || window.filter(t => now - t <= 10_000).length < 3) return;
    this.nextReport = now + 3_000;
    window.length = 0;
    void this.agent.post('/v1/compute/protection/latency', {}, 5000).catch(() =>
      Logger.warn('Local latency protection signal was not acknowledged', 'LocalLatencyMonitor'));
  }
}
