// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { API, Client, hostCompany, newCompany } from './client.js';

describe('API docs', () => {
  it('are refused without a sign-in, and the page itself sends a browser to sign in', async () => {
    const page = await fetch(`${API()}/api/docs`, { redirect: 'manual' });
    expect(page.status).toBe(302);
    expect(page.headers.get('location')).toBe('/login?next=%2Fapi%2Fdocs');

    const json = await new Client().req('GET', '/api/docs-json');
    expect(json.status).toBe(401);
    expect(json.headers.get('content-type')).toContain('application/problem+json');
    expect(json.body.code).toBe('UNAUTHENTICATED');

    const badKey = await new Client().req('GET', '/api/docs-json', undefined, { authorization: 'Bearer tsk_not-a-key' });
    expect(badKey.status).toBe(401);
  });

  it('describe request bodies, queries and path parameters from the Zod schemas that validate them', async () => {
    const { client } = await newCompany();
    const res = await client.req('GET', '/api/docs-json');
    expect(res.status).toBe(200);
    const doc = res.body;
    expect(doc.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' });

    const createShare = doc.paths['/api/v1/server/smb/shares'].post.requestBody.content['application/json'].schema;
    expect(createShare.required).toEqual(expect.arrayContaining(['name', 'path', 'grants']));
    expect(createShare.properties.grants).toMatchObject({ type: 'array', minItems: 1 });
    expect(createShare.properties.enabled).toMatchObject({ type: 'boolean', default: true });

    const activity = doc.paths['/api/v1/server/smb/activity'].get.parameters;
    expect(activity).toEqual(
      expect.arrayContaining([expect.objectContaining({ in: 'query', name: 'limit', required: false, schema: expect.objectContaining({ maximum: 200, default: 20 }) })]),
    );
    // A pattern never leaves Swagger UI to make up random text: the schema's example, or its format's, or "string".
    expect(createShare.properties.name.example).toBe('media');
    expect(createShare.properties.path.example).toBe('/mnt/user/media');
    // …and every example is one the field takes. A string with two patterns is an allOf of them: its example is theirs.
    const madeUp: string[] = [];
    const generic: string[] = [];
    const wrong: string[] = [];
    const walk = (node: unknown, at: string, example?: unknown): void => {
      if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${at}[${i}]`, example));
      if (!node || typeof node !== 'object') return;
      const s = node as Record<string, unknown>;
      const ex = 'example' in s ? s.example : example;
      if (s.type === 'string' && typeof s.pattern === 'string') {
        if (ex === undefined && !['examples', 'default', 'enum'].some((k) => k in s)) madeUp.push(at);
        if (ex === 'string') generic.push(at);
        if (typeof ex === 'string' && ex !== 'string' && !new RegExp(s.pattern, 'u').test(ex)) wrong.push(`${at}: ${ex}`);
      }
      for (const [k, v] of Object.entries(s)) walk(v, `${at}.${k}`, k === 'allOf' ? ex : undefined);
    };
    walk(doc.paths, 'paths');
    expect(madeUp).toEqual([]);
    expect(generic).toEqual([]);
    expect(wrong).toEqual([]);

    // Every query value too, the small ones included.
    expect(doc.paths['/api/v1/server/packages/search'].get.parameters).toEqual([expect.objectContaining({ in: 'query', name: 'q', required: true, schema: expect.objectContaining({ example: 'htop' }) })]);
    expect(doc.paths['/api/v1/ai-agents'].get.parameters).toEqual([expect.objectContaining({ in: 'query', name: 'fresh', required: false, schema: expect.objectContaining({ enum: ['true', 'false'] }) })]);
    const owner = (await hostCompany()).client;
    const badSearch = await owner.req('GET', '/api/v1/server/packages/search?q=a');
    expect(badSearch.status).toBe(400);
    expect(badSearch.body.code).toBe('VALIDATION_FAILED');
    expect((await owner.req('GET', '/api/v1/ai-agents?fresh=yes')).status).toBe(400);

    const access = doc.paths['/api/v1/server/smb/shares/{name}/access'].get.parameters;
    expect(access).toEqual([expect.objectContaining({ in: 'path', name: 'name', required: true, schema: expect.objectContaining({ type: 'string', pattern: expect.any(String) }) })]);
  });

  it('give every route a summary and a section, and say what it needs and how it can be refused', async () => {
    const { client } = await newCompany();
    const doc = (await client.req('GET', '/api/docs-json')).body;
    const sections = new Set(doc.tags.map((t: { name: string }) => t.name));
    const ops = Object.values(doc.paths).flatMap((methods) => Object.values(methods as Record<string, any>));
    expect(ops.filter((op) => !op.summary).map((op) => op.operationId)).toEqual([]);
    expect(ops.filter((op) => op.tags?.length !== 1 || !sections.has(op.tags[0])).map((op) => op.operationId)).toEqual([]);

    // Public routes need no key, every path of them (`/health` and `/health/ready` are one handler).
    for (const path of ['/api/v1/health', '/api/v1/health/ready', '/api/v1/health/live']) expect(doc.paths[path].get.security).toEqual([]);

    const createShare = doc.paths['/api/v1/server/smb/shares'].post;
    expect(createShare.tags).toEqual(['SMB Shares']);
    expect(createShare.description).toContain('`server:manage`');
    expect(createShare.description).toContain('step-up');
    expect(createShare.responses['403'].description).toContain('STEP_UP_REQUIRED');
    expect(createShare.responses['400'].content['application/problem+json'].schema).toEqual({ $ref: '#/components/schemas/Problem' });
    // Each error shows an example of itself.
    expect(createShare.responses['403'].content['application/problem+json'].example).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(createShare.responses['429'].content['application/problem+json'].example).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
    const listShares = doc.paths['/api/v1/server/smb/shares'].get;
    expect(listShares.description).toBe('Needs the permission `server:read`.');
    expect(listShares.responses['400']).toBeUndefined();
  });

  it('describe what every route answers, from the types its handler returns', async () => {
    // Generated by scripts/openapi-responses.mjs (`typecheck` fails when it is not up to date).
    const generated = JSON.parse(readFileSync(new URL('../openapi/responses.json', import.meta.url), 'utf8'));
    expect(generated.untyped).toEqual([]);
    expect(generated.unchecked).toEqual([]);

    const { client } = await newCompany();
    const doc = (await client.req('GET', '/api/docs-json')).body;
    const missing: string[] = [];
    for (const [path, methods] of Object.entries(doc.paths as Record<string, Record<string, any>>)) {
      for (const [method, op] of Object.entries(methods)) {
        const ok = Object.entries(op.responses as Record<string, any>).filter(([code]) => /^[23]/.test(code));
        if (!ok.length || ok.some(([code, r]) => !r.content && r.description !== 'Success, with no body' && !code.startsWith('3'))) missing.push(`${method} ${path}`);
      }
    }
    expect(missing).toEqual([]);
    const refs = new Set<string>();
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      if (typeof (n as { $ref?: unknown }).$ref === 'string') refs.add((n as { $ref: string }).$ref);
      Object.values(n).forEach(walk);
    };
    walk(doc);
    expect([...refs].filter((r) => !doc.components.schemas[r.split('/').pop()!])).toEqual([]);

    // A shared type is a component, with the comments of its fields.
    expect(doc.paths['/api/v1/server/smb/shares'].get.responses['200'].content['application/json'].schema).toEqual({ type: 'array', items: { $ref: '#/components/schemas/SmbShare' } });
    const share = doc.components.schemas.SmbShare;
    expect(share.required).toEqual(expect.arrayContaining(['name', 'path', 'connections']));
    expect(share.properties.sizeBytes).toMatchObject({ type: 'number', nullable: true, description: expect.stringContaining('null until measured') });
    // What the host agent answers, for a route that passes it on.
    expect(doc.paths['/api/v1/server/dns/config'].post.responses['200'].content['application/json'].schema).toEqual({ type: 'object', properties: { ok: { type: 'boolean', enum: [true] } }, required: ['ok'] });
    // …and the body it takes.
    expect(doc.paths['/api/v1/server/dns/config'].post.requestBody.content['application/json'].schema.properties.servers).toMatchObject({ type: 'array', example: ['1.1.1.1', '9.9.9.9'] });
    // No body, a file.
    expect(doc.paths['/api/v1/me/api-keys/{id}'].delete.responses['204'].description).toBe('Success, with no body');
    expect(doc.paths['/api/v1/server/files/download'].get.responses['200'].content['*/*'].schema).toEqual({ type: 'string', format: 'binary' });
  });

  it('can be read with an API key, a key that only reads too', async () => {
    const { client, password } = await newCompany();
    await client.post('/me/step-up', { password });
    const key = (await client.post('/me/api-keys', { name: 'docs' })).body.secret as string;
    const res = await new Client().req('GET', '/api/docs-json', undefined, { authorization: `Bearer ${key}` });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(100);
  });

  it('are the file the phone apps build their client from, as the API serves them', async () => {
    const { client } = await newCompany();
    const served = (await client.req('GET', '/api/docs-json')).body;
    const file = JSON.parse(readFileSync(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
    // The file's version is the API's, not a release's.
    served.info.version = 'v1';
    const routes = [...new Set([...Object.keys(served.paths), ...Object.keys(file.paths)])];
    const differ = routes.filter((r) => JSON.stringify(served.paths[r]) !== JSON.stringify(file.paths[r]));
    expect(differ, 'openapi/openapi.json is out of date: pnpm --filter @servix/api docs:openapi').toEqual([]);
    expect(JSON.stringify({ ...served, paths: null }), 'openapi/openapi.json is out of date: pnpm --filter @servix/api docs:openapi').toBe(JSON.stringify({ ...file, paths: null }));
  });
});
