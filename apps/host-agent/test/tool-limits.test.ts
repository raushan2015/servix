// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { parseAntigravityLimits, parseClaudeLimits, parseCodexLimits, toIso } from '../src/runtime/tool-limits.js';

describe('toIso', () => {
  it('accepts ISO strings, unix seconds and unix milliseconds while dropping epoch-0', () => {
    expect(toIso('2026-12-10T00:20:23Z')).toBe('2026-12-10T00:20:23.000Z');
    expect(toIso('1970-01-01T00:00:00Z')).toBeNull();
    expect(toIso(0)).toBeNull();
    expect(toIso(1798849360)).toBe(new Date(1798849360 * 1000).toISOString());
    expect(toIso(1798849360000)).toBe(new Date(1798849360000).toISOString());
    expect(toIso(null)).toBeNull();
  });
});

describe('parseAntigravityLimits', () => {
  it('extracts grouped 5-hour and weekly buckets sorted 5h first and filters epoch-0 resets', () => {
    const raw = JSON.stringify({
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          groups: [
            {
              name: 'Gemini Models',
              buckets: [
                { id: 'gemini-weekly', window: 'weekly', remaining_fraction: 0.9897, reset_time: '2026-12-10T00:20:23Z' },
                { id: 'gemini-5h', window: '5h', remaining_fraction: 0.9788, reset_time: '2026-12-03T05:20:23Z' },
              ],
            },
            {
              name: 'Claude and GPT models',
              buckets: [
                { id: '3p-weekly', window: 'weekly', remaining_fraction: 0.5, reset_time: '2026-12-05T11:56:33Z' },
                { id: '3p-5h', window: '5h', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
              ],
            },
          ],
        },
      },
    });

    expect(parseAntigravityLimits(raw)).toEqual([
      { group: 'Gemini Models', window: '5h', label: '5-hour', availablePct: 98, resetsAt: '2026-12-03T05:20:23.000Z' },
      { group: 'Gemini Models', window: 'weekly', label: 'Weekly', availablePct: 99, resetsAt: '2026-12-10T00:20:23.000Z' },
      { group: 'Claude and GPT models', window: '5h', label: '5-hour', availablePct: 100, resetsAt: null },
      { group: 'Claude and GPT models', window: 'weekly', label: 'Weekly', availablePct: 50, resetsAt: '2026-12-05T11:56:33.000Z' },
    ]);
  });

  it('returns empty array on malformed output', () => {
    expect(parseAntigravityLimits('not json')).toEqual([]);
  });
});

describe('parseCodexLimits', () => {
  it('parses primary 5h and secondary weekly windows from account/rateLimits/read', () => {
    const raw = JSON.stringify({
      id: 2,
      result: {
        rateLimits: {
          limitId: 'codex',
          primary: { usedPercent: 22, windowDurationMins: 300, resetsAt: 1796275200 },
          secondary: { usedPercent: 64, windowDurationMins: 10080, resetsAt: 1796800000 },
        },
      },
    });

    expect(parseCodexLimits(raw)).toEqual([
      { group: null, window: '5h', label: '5-hour', availablePct: 78, resetsAt: new Date(1796275200 * 1000).toISOString() },
      { group: null, window: 'weekly', label: 'Weekly', availablePct: 36, resetsAt: new Date(1796800000 * 1000).toISOString() },
    ]);
  });

  it('handles single 30-day window plans cleanly', () => {
    const raw = JSON.stringify({
      id: 2,
      result: {
        rateLimits: {
          limitId: 'codex',
          primary: { usedPercent: 0, windowDurationMins: 43200, resetsAt: 1798849360 },
          secondary: null,
        },
      },
    });

    expect(parseCodexLimits(raw)).toEqual([
      { group: null, window: 'other', label: '30-day', availablePct: 100, resetsAt: new Date(1798849360 * 1000).toISOString() },
    ]);
  });
});

describe('parseClaudeLimits', () => {
  it('parses five_hour and seven_day from control_response', () => {
    const raw = JSON.stringify({
      type: 'control_response',
      response: {
        subtype: 'success',
        request_id: 'usage_1',
        response: {
          rate_limits_available: true,
          rate_limits: {
            five_hour: { used_percentage: 12.5, resets_at: '2026-12-03T18:00:00Z' },
            seven_day: { utilization: 70, reset: 1796800000 },
          },
        },
      },
    });

    expect(parseClaudeLimits(raw)).toEqual([
      { group: null, window: '5h', label: '5-hour', availablePct: 88, resetsAt: '2026-12-03T18:00:00.000Z' },
      { group: null, window: 'weekly', label: 'Weekly', availablePct: 30, resetsAt: new Date(1796800000 * 1000).toISOString() },
    ]);
  });

  it('returns empty array when rate_limits is null', () => {
    const raw = JSON.stringify({
      type: 'control_response',
      response: { subtype: 'success', request_id: 'usage_1', response: { rate_limits_available: false, rate_limits: null } },
    });
    expect(parseClaudeLimits(raw)).toEqual([]);
  });
});
