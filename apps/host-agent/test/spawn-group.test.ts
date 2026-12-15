// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { spawnGroup } from '../src/spawn-group.js';

const alive = (mark: string) => execFileSync('sh', ['-c', `ps -eo args | grep -F -- "${mark}" | grep -v grep | wc -l`], { encoding: 'utf8' }).trim();
const env = { PATH: process.env.PATH ?? '/usr/bin:/bin' };
const end = (r: ReturnType<typeof spawnGroup>) => new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => r.child.on('close', (code, signal) => resolve({ code, signal })));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('a command whose time is up', () => {
  it('is stopped together with what it started', async () => {
    // The mark is an argument of the sleeps only: `sleep 1000.<mark>` would not be a number.
    const mark = `31${Date.now() % 100000}`;
    const r = spawnGroup('sh', ['-c', `sleep ${mark} | cat; sleep ${mark}`], { env, timeoutMs: 300, graceMs: 300 });
    r.child.stdin.end();
    await end(r);
    await wait(700);
    expect(r.timedOut()).toBe(true);
    expect(alive(`sleep ${mark}`)).toBe('0');
  });

  it('is killed when it does not listen to TERM', async () => {
    const mark = `32${Date.now() % 100000}`;
    const r = spawnGroup('sh', ['-c', `trap '' TERM; sleep ${mark} & wait; sleep ${mark}`], { env, timeoutMs: 300, graceMs: 300 });
    r.child.stdin.end();
    await end(r);
    await wait(300);
    expect(alive(`sleep ${mark}`)).toBe('0');
  });

  it('is left alone when it ends in time', async () => {
    const r = spawnGroup('sh', ['-c', 'echo done; exit 3'], { env, timeoutMs: 5000 });
    let out = '';
    r.child.stdout.on('data', (c: Buffer) => (out += c.toString()));
    r.child.stdin.end();
    expect(await end(r)).toEqual({ code: 3, signal: null });
    expect(out).toBe('done\n');
    expect(r.timedOut()).toBe(false);
  });
});
