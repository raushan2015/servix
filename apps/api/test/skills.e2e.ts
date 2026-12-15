// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { hostCompany, newCompany } from './client.js';

describe('skills library', () => {
  it('lists the imported skills with licenses and sources', async () => {
    const { client: c } = await hostCompany();
    const lib = (await c.get('/skills')).body;
    expect(lib.skills).toHaveLength(209);
    expect(lib.sources.map((s: { id: string }) => s.id)).toEqual(['hermes-agent', 'archify']);
    expect((await c.get('/skills/archify/archify')).body).toMatchObject({ name: 'archify', source: 'archify', license: 'MIT' });
    expect(lib.settings).toEqual({ allowScripts: false, installed: [] });
    expect(lib.sources[0].about).toMatch(/NousResearch\/hermes-agent at commit/);
    const tdd = (await c.get('/skills/hermes/test-driven-development')).body;
    expect(tdd).toMatchObject({ name: 'test-driven-development', license: 'MIT', linux: true, installed: false });
    expect(tdd.markdown).toMatch(/^---\nname: test-driven-development/);
    expect((await c.get('/skills/hermes/nope')).status).toBe(404);
  });

  it('refuses unknown or macOS-only skills, and records nothing as installed that the server did not take', async () => {
    const { client: c } = await hostCompany();
    expect((await c.req('PUT', '/api/v1/skills/installed', { skills: ['hermes/does-not-exist'] })).body.code).toBe('UNKNOWN_SKILL');
    expect((await c.req('PUT', '/api/v1/skills/installed', { skills: ['hermes/apple-notes'] })).body.code).toBe('SKILL_NOT_SUPPORTED');
    // No host agent in the tests: the skills cannot be put on the server, so the choice is not kept.
    expect((await c.req('PUT', '/api/v1/skills/installed', { skills: ['hermes/systematic-debugging'] })).status).toBeGreaterThanOrEqual(500);
    expect((await c.get('/skills')).body.settings.installed).toEqual([]);
  });

  it('is the server owner’s: another workspace on the same server cannot read or change it', async () => {
    await hostCompany();
    const { client: other } = await newCompany();
    expect((await other.get('/skills')).status).toBe(403);
    expect((await other.req('PUT', '/api/v1/skills/scripts', { allow: true })).status).toBe(403);
  });
});
