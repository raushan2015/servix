// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { orphanScript } from '../src/runtime/runs.js';

/** How many `sleep <mark>` run: the program itself, not the shells whose command line names it. */
const alive = (mark: string) => execFileSync('sh', ['-c', `ps -eo comm,args | awk '$1 == "sleep" && $3 == "${mark}"' | wc -l`], { encoding: 'utf8' }).trim();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('runs left by the agent before', () => {
  it('are stopped with what they started; a number that went to another program is left alone', async () => {
    const prefix = join(mkdtempSync(join(tmpdir(), 'servix-orphans-')), 'run-');
    const mark = `41${Date.now() % 100000}`;
    // As a run starts: a shell writes its own number and becomes `timeout`, which leads a group of its own.
    const run = spawn('sh', ['-c', `echo $$ > ${prefix}a.pid; exec timeout -s TERM 600 sh -c 'sleep ${mark} | cat'`], { detached: true, stdio: 'ignore' });
    run.unref();
    // A file whose number now belongs to something else (this test), and one that holds no number.
    writeFileSync(`${prefix}b.pid`, String(process.pid));
    writeFileSync(`${prefix}c.pid`, 'not a number');
    await wait(400);
    expect(alive(mark)).toBe('1');

    const out = execFileSync('sh', ['-c', orphanScript(prefix, 1)], { encoding: 'utf8' });
    expect(out.trim()).toBe('1');
    await wait(300);
    expect(alive(mark)).toBe('0');
    // This process was not what the file was written for.
    expect(process.kill(process.pid, 0)).toBe(true);
    for (const f of ['a', 'b', 'c']) expect(existsSync(`${prefix}${f}.pid`)).toBe(false);
  });

  it('finds nothing where nothing was left', () => {
    expect(execFileSync('sh', ['-c', orphanScript(join(tmpdir(), `servix-none-${Date.now()}-`), 1)], { encoding: 'utf8' }).trim()).toBe('0');
  });
});
