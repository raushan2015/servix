// Author: RAUSHAN KUMAR CHAUDHARY
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createPrismaClient } from '@servix/database';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import { inject } from 'vitest';

export const API = () => inject('api');
const ORIGIN = 'http://localhost:3210';

export interface Res<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

/** Minimal HTTP client with a cookie jar, like a browser session. */
export class Client {
  cookie = '';

  async req<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Res<T>> {
    const res = await fetch(`${API()}${path}`, {
      method,
      headers: { origin: ORIGIN, ...(body !== undefined && { 'content-type': 'application/json' }), ...(this.cookie && { cookie: this.cookie }), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    // Merge by name like a browser: a response that clears one cookie keeps the others.
    const jar = new Map(this.cookie ? this.cookie.split('; ').map((c) => [c.slice(0, c.indexOf('=')), c] as const) : []);
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0]!;
      const name = pair.slice(0, pair.indexOf('='));
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || pair.endsWith('=')) jar.delete(name);
      else jar.set(name, pair);
    }
    this.cookie = [...jar.values()].join('; ');
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('json');
    return { status: res.status, body: text ? (json ? JSON.parse(text) : text) : undefined, headers: res.headers };
  }

  get = <T = any>(p: string) => this.req<T>('GET', `/api/v1${p}`);
  post = <T = any>(p: string, b?: unknown, h?: Record<string, string>) => this.req<T>('POST', `/api/v1${p}`, b ?? {}, h);
  patch = <T = any>(p: string, b: unknown) => this.req<T>('PATCH', `/api/v1${p}`, b);
  del = <T = any>(p: string) => this.req<T>('DELETE', `/api/v1${p}`);
}

let prisma: ReturnType<typeof createPrismaClient> | undefined;

/**
 * A workspace with its owner, signed in. Written straight into the database: the API registers only the first
 * account of a new install (onboarding.e2e.ts), and the tests need many. It does not own the server (hostCompany).
 */
export async function newCompany(name = `Co ${randomUUID().slice(0, 8)}`) {
  const owner = await newAccount('owner', 'Test Owner');
  const org = await prisma!.organization.create({
    data: { name, slug: `co-${randomUUID().slice(0, 12)}`, kind: 'company', industry: 'Software & IT Services', size: '1-10', country: 'JP', timezone: 'Asia/Tokyo', members: { create: { userId: owner.userId, role: 'owner', title: 'Administrator' } } },
  });
  return { client: await signedIn(owner), orgId: org.id, email: owner.email, password: owner.password };
}

/** One more person in a workspace, with this role, signed in. */
export async function newMember(orgId: string, role: 'admin' | 'operator' | 'viewer', name = 'Test Member') {
  const account = await newAccount(role, name);
  await prisma!.member.create({ data: { organizationId: orgId, userId: account.userId, role } });
  return { client: await signedIn(account), ...account };
}

async function newAccount(prefix: string, name: string) {
  prisma ??= createPrismaClient(inject('dbUrl'));
  const email = `${prefix}-${randomUUID().slice(0, 8)}@example.com`;
  const password = 'Str0ng!Passw0rd#';
  const user = await prisma.user.create({ data: { name, email, accounts: { create: { accountId: email, providerId: 'credential', password: await hashPassword(password) } } } });
  await prisma.account.updateMany({ where: { userId: user.id }, data: { accountId: user.id } });
  return { userId: user.id, email, password };
}

async function signedIn(account: { email: string; password: string }) {
  const c = new Client();
  // Sign-in is limited per address; every test account arrives from its own.
  const res = await c.req('POST', '/api/auth/sign-in/email', { email: account.email, password: account.password }, { 'x-forwarded-for': [10, ...randomBytes(3)].join('.') });
  if (res.status !== 200) throw new Error(`sign-in failed ${res.status} ${JSON.stringify(res.body)}`);
  return c;
}

/** A company that owns the server (Organization.hostOwner) — only it may use My Server. */
export async function hostCompany(name?: string) {
  const co = await newCompany(name);
  await ownTheServer(co.orgId);
  return co;
}

/** The server has one owner (a unique index says so): this workspace takes it over from whichever had it. */
export async function ownTheServer(orgId: string) {
  await sql(`UPDATE organization SET "hostOwner" = false WHERE "hostOwner" AND id <> $1`, [orgId]);
  await sql(`UPDATE organization SET "hostOwner" = true WHERE id = $1`, [orgId]);
}

/** Direct SQL for arranging states the API has no endpoint for yet (e.g. extra members). */
export async function sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: inject('dbUrl') });
  await client.connect();
  try {
    return (await client.query(text, params)).rows as T[];
  } finally {
    await client.end();
  }
}

export const settle = () => new Promise((r) => setTimeout(r, 300));

/** RFC 6238 TOTP (SHA-1, 6 digits, 30 s) — what an authenticator app computes. */
export function totp(uri: string, at = Date.now()): string {
  const secret = new URL(uri).searchParams.get('secret')!;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1]! & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, '0');
}
