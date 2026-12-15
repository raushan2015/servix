// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { AI_PROVIDERS, resolveBaseUrl } from '../src/index.js';

describe('provider registry', () => {
  it('has unique keys and was checked against each vendor', () => {
    const keys = AI_PROVIDERS.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of AI_PROVIDERS) expect(p.verified, p.key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('lists each model once, with list prices that are not negative', () => {
    for (const p of AI_PROVIDERS) {
      const ids = p.models.map((m) => m.id);
      expect(new Set(ids).size, p.key).toBe(ids.length);
      for (const m of p.models) {
        expect(m.input ?? 0, `${p.key}/${m.id}`).toBeGreaterThanOrEqual(0);
        expect(m.output ?? 0, `${p.key}/${m.id}`).toBeGreaterThanOrEqual(0);
        if (p.models.length && p.kind !== 'local') expect(p.modelTypes, `${p.key}/${m.id}`).toContain(m.type);
      }
    }
  });

  it('can reach every API: a base URL whose placeholders are all declared fields', () => {
    for (const p of AI_PROVIDERS) {
      if (!p.api) {
        expect(p.subscription, p.key).toBeDefined();
        continue;
      }
      const fields = Object.fromEntries((p.api.fields ?? []).map((f) => [f.key, f.default ?? 'x']));
      const urls = [p.api.baseUrl, p.api.test.path, p.api.modelList?.path].filter((u): u is string => !!u && /^https?:/.test(u));
      for (const u of urls) expect(resolveBaseUrl(u, fields), `${p.key}: ${u}`).toMatch(/^https?:\/\/[^{}]+$/);
      if (p.kind === 'local') expect(p.api.keyOptional, p.key).toBe(true);
      // A POST probe must name a model it can resolve.
      if (JSON.stringify(p.api.test.body ?? {}).includes('$model')) expect(p.models.length, p.key).toBeGreaterThan(0);
    }
  });

  it('fills placeholders safely', () => {
    expect(resolveBaseUrl('https://{resource}.openai.azure.com/openai/v1', { resource: 'acme' })).toBe('https://acme.openai.azure.com/openai/v1');
    expect(resolveBaseUrl('https://api.z.ai/api/{plan}', { plan: 'coding/paas/v4' })).toBe('https://api.z.ai/api/coding/paas/v4');
    expect(resolveBaseUrl('https://{resource}.x.com', { resource: 'a?b#c' })).toBe('https://a%3Fb%23c.x.com');
    expect(resolveBaseUrl('https://{resource}.x.com', {})).toBeUndefined();
  });
});
