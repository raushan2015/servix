// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    api: string;
    dbUrl: string;
  }
}

/**
 * Needs TEST_DATABASE_URL (a role allowed to CREATE DATABASE) — see
 * docs/BACKEND-ARCHITECTURE.md §14. Redis uses TEST_REDIS_URL (default db 15).
 */
/** A free port for this run's API, so parallel runs (CI and a developer's) never meet. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}
let api: ChildProcess | undefined;

function testDbUrl() {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error('Set TEST_DATABASE_URL to run integration tests');
  const url = new URL(base);
  const admin = new URL(base);
  admin.pathname = '/postgres';
  url.pathname = `/servix_test_${process.pid}`;
  return { admin: admin.toString(), url: url.toString(), name: url.pathname.slice(1) };
}

async function sql(adminUrl: string, text: string) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(text);
  } finally {
    await client.end();
  }
}

/** Whether a process with this id runs on this machine. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM: it exists and is someone else's.
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * A run that was cancelled never reached its teardown and left its database behind. Each is named after the
 * process that made it: those whose process is gone, and that nobody is connected to, are dropped here.
 */
async function dropLeftovers(adminUrl: string) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ datname: string }>(
      // Only this role's own: CI and a developer share a cluster under different roles, and neither may drop the other's.
      `SELECT d.datname FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba WHERE d.datname ~ '^servix_test_[0-9]+$' AND r.rolname = current_user AND NOT EXISTS (SELECT 1 FROM pg_stat_activity a WHERE a.datname = d.datname)`,
    );
    for (const { datname } of rows) {
      if (alive(Number(datname.slice('servix_test_'.length)))) continue;
      await client.query(`DROP DATABASE IF EXISTS ${datname} WITH (FORCE)`).catch(() => undefined);
    }
  } finally {
    await client.end();
  }
}

export async function setup(project: TestProject) {
  // Fresh port each run: a test API left over from a cancelled run can never answer these tests.
  const API_PORT = await freePort();
  const db = testDbUrl();
  await dropLeftovers(db.admin).catch(() => undefined);
  await sql(db.admin, `DROP DATABASE IF EXISTS ${db.name} WITH (FORCE)`);
  await sql(db.admin, `CREATE DATABASE ${db.name}`);
  // As the installer does: the tests' own SQL (`now()`) must agree with the API, whatever zone this PostgreSQL runs in.
  await sql(db.admin, `ALTER DATABASE ${db.name} SET timezone TO 'UTC'`);
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: resolve(import.meta.dirname, '../../../../packages/database'),
    // No host agent in tests: My Server endpoints must report that cleanly.
    env: { ...process.env, DATABASE_URL: db.url, HOST_AGENT_TOKEN: '' },
    stdio: 'ignore',
  });

  // Own build directory: never touch dist/, which the dev container is running from.
  execFileSync('pnpm', ['exec', 'tsc', '-p', 'tsconfig.build.json', '--outDir', 'dist-test'], {
    cwd: resolve(import.meta.dirname, '../..'),
    stdio: 'inherit',
  });

  const env = {
    // The skill library as it ships, whatever this machine keeps beside its data.
    SERVIX_SKILLS_DIR: '/nonexistent/servix-skills',
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    API_PORT: String(API_PORT),
    DATABASE_URL: db.url,
    REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6391/15',
    BETTER_AUTH_SECRET: 'integration-test-secret-integration-test-secret',
    BETTER_AUTH_URL: 'http://localhost:3210',
    WEB_URL: 'http://localhost:3210',
    WEB_PORT: '3210',
    API_RATE_LIMIT_PER_MIN: '100000',
  };
  api = spawn(process.execPath, ['dist-test/main.js'], { cwd: resolve(import.meta.dirname, '../..'), env, stdio: ['ignore', 'ignore', 'inherit'] });

  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`http://127.0.0.1:${API_PORT}/api/v1/health`)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  project.provide('api', `http://127.0.0.1:${API_PORT}`);
  project.provide('dbUrl', db.url);

  return async () => {
    api?.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 500));
    await sql(db.admin, `DROP DATABASE IF EXISTS ${db.name} WITH (FORCE)`);
  };
}
