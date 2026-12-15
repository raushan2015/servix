// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import { LocalLatencyMonitor } from '../../src/modules/compute/services/local-latency-monitor.js';

it('requires recent repeated local violations for the same service, then suppresses duplicate signals', async () => {
  const post = vi.fn().mockResolvedValue({});
  const monitor = new LocalLatencyMonitor({ post } as never);
  monitor.record('first', 200, 120, 100, 0);
  monitor.record('second', 500, 5, 100, 10);
  monitor.record('first', 200, 140, 100, 11_000);
  monitor.record('first', 200, 140, 100, 11_200);
  expect(post).not.toHaveBeenCalled();
  monitor.record('first', 503, 5, 100, 11_300);
  monitor.record('first', 200, 180, 100, 11_400);
  expect(post).toHaveBeenCalledExactlyOnceWith('/v1/compute/protection/latency', {}, 5000);
});

it('expires isolated slow reads even under high request rates', () => {
  const post = vi.fn();
  const monitor = new LocalLatencyMonitor({ post } as never);
  for (let i = 0; i < 100; i++) monitor.record('a', 200, i % 10 ? 20 : 210, 100, i);
  expect(post).not.toHaveBeenCalled();
});
