// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cliTool, HERMES_RUN_USER } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { describe, expect, it } from 'vitest';
import {
  configureHermesProvider,
  deleteHermesChatSession,
  ensureHermesUserProfile,
  getHermesChatSession,
  hermesLayoutVars,
  hermesProfileSlug,
  parseHermesAuthList,
  resetHermesSessions,
  setHermesChatSession,
} from '../src/runtime/hermes.js';
import { planInstall } from '../src/runtime/plan.js';
import { startServerRelay } from '../src/runtime/server-relay.js';
import type { ExecOptions, ExecResult, Target } from '../src/runtime/target.js';

const all = (on: string[]) => Object.fromEntries(on.map((c) => [c, true]));
const system = (over: Partial<RuntimeDetection> = {}): RuntimeDetection => ({
  target: 'host',
  os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu 26.04', version: '26.04', family: 'debian' },
  arch: 'x86_64',
  libc: 'glibc',
  packageManager: 'apt',
  immutableRoot: false,
  isRoot: true,
  toolsDir: '/opt/servix/tools',
  commands: all(['apt-get', 'bash', 'tar', 'xz', 'curl', 'ca-certificates', 'git', 'rg', 'ps']),
  nodeVersion: 'v24.0.0',
  ...over,
});

function mockTarget(fn: (script: string, o?: ExecOptions) => ExecResult | Promise<ExecResult>): Target {
  return { kind: 'host', label: 'mock', exec: async (s, o) => fn(s, o) };
}

function localExecTarget(): Target {
  return {
    kind: 'host',
    label: 'local',
    exec: async (script, o) => {
      try {
        const out = execFileSync('/bin/sh', ['-c', script], {
          env: { ...process.env, ...(o?.env ?? {}) },
          input: o?.input,
          encoding: 'utf8',
        });
        return { code: 0, output: out };
      } catch (e: unknown) {
        const err = e as { status?: number; stdout?: string; stderr?: string };
        return { code: err.status ?? 1, output: `${err.stdout ?? ''}${err.stderr ?? ''}` };
      }
    },
  };
}

describe('Hermes managed runtime security & isolation', () => {
  it('installs from NousResearch/hermes-agent on stable channel under servix-hermes and backs up before update', () => {
    const hermes = cliTool('hermes')!;
    const installPlan = planInstall(system(), [hermes], false);
    const installScript = installPlan.steps.find((s) => s.title === 'Install Hermes Agent')!.script;
    expect(installScript).toContain('https://raw.githubusercontent.com/NousResearch/hermes-agent/');
    expect(installScript).toContain('--channel stable');
    expect(installScript).toContain('--non-interactive --skip-browser --skip-computer-use');
    expect(installScript).toContain(HERMES_RUN_USER);
    expect(installScript).toContain('config set auth.adopt_external_logins false');
    expect(installScript).not.toContain('hermes-agent.nousresearch.com/install.sh');

    const updatePlan = planInstall(system(), [hermes], true);
    const updateScript = updatePlan.steps.find((s) => s.title === 'Update Hermes Agent')!.script;
    expect(updateScript).toContain('hermes update --backup --yes --channel stable');
  });

  it('preserves the host launcher when the native Hermes update fails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'servix-hermes-update-'));
    try {
      const script = planInstall(system(), [cliTool('hermes')!], true).steps.find((s) => s.title === 'Update Hermes Agent')!.script;
      writeFileSync(join(dir, 'hermes'), '#!/bin/sh\necho "$@" > "$HOME/args"\nexit 42\n', { mode: 0o755 });
      const result = spawnSync('/bin/sh', ['-c', script], { env: { HOME: dir, PATH: dir } });
      expect(result.status).toBe(42);
      expect(readFileSync(join(dir, 'args'), 'utf8').trim()).toBe('update --backup --yes --channel stable');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ignores an empty installation directory and recognizes a managed Hermes checkout', () => {
    const base = mkdtempSync(join(tmpdir(), 'servix-layout-'));
    try {
      mkdirSync(join(base, 'install/hermes_cli'), { recursive: true });
      mkdirSync(join(base, 'home'));
      writeFileSync(join(base, 'hermes'), '#!/bin/sh\n', { mode: 0o755 });
      const inspect = () =>
        execFileSync('/bin/sh', ['-c', `${hermesLayoutVars(base, '/host')}\necho "$sandbox $eff_home"`], {
          env: { PATH: `${base}:/usr/bin:/bin` },
          encoding: 'utf8',
        }).trim();
      expect(inspect()).toBe('0 /host/.hermes');
      writeFileSync(join(base, 'install/hermes_cli/main.py'), '');
      expect(inspect()).toBe(`1 ${base}/home`);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('passes API keys exclusively via stdin, never in shell command strings or argv', async () => {
    const seen: { script: string; input?: string }[] = [];
    const canary = 'sk-or-SUPER-SECRET-CANARY-999';
    const target = mockTarget((script, o) => {
      seen.push({ script, input: o?.input?.toString('utf8') });
      if (script.includes('NOT_INSTALLED')) {
        return {
          code: 0,
          output: JSON.stringify({
            ver: 'Hermes Agent v0.23.6',
            commit: 'a6d60eda2aa6',
            runUser: HERMES_RUN_USER,
            prov: '"openrouter"',
            mod: '"anthropic/claude-sonnet-4.6"',
            burl: 'null',
            auth: 'openrouter (1 credentials):\n  #1  Primary key          api_key id=abc123 priority=0 manual',
            hasGemini: false,
            hasOpenAiEnv: false,
            backups: 1,
            sessions: 0,
          }),
        };
      }
      return { code: 0, output: '' };
    });

    const overview = await configureHermesProvider(target, system(), '/root', {
      provider: 'openrouter',
      apiKey: canary,
      defaultModel: 'anthropic/claude-sonnet-4.6',
      label: 'Primary key',
      makeDefault: true,
    });

    const authCall = seen.find((c) => c.script.includes('hermes auth add'));
    expect(authCall).toBeDefined();
    expect(authCall!.input).toBe(`${canary}\n`);
    for (const c of seen) {
      expect(c.script).not.toContain(canary);
    }
    expect(overview.configuredProviders[0]).toMatchObject({
      provider: 'openrouter',
      labels: ['Primary key'],
      active: true,
    });

    // Env-backed providers (gemini / custom) also read fd 0 directly inside Node without shell/argv exposure.
    const envSeen: { script: string; input?: string }[] = [];
    const envTarget = mockTarget((script, o) => {
      envSeen.push({ script, input: o?.input?.toString('utf8') });
      if (script.includes('NOT_INSTALLED')) {
        return {
          code: 0,
          output: JSON.stringify({
            ver: 'Hermes Agent v0.23.6',
            commit: 'a6d60eda2aa6',
            runUser: HERMES_RUN_USER,
            prov: '"gemini"',
            mod: '"gemini-2.5-pro"',
            burl: 'null',
            auth: '',
            hasGemini: true,
            hasOpenAiEnv: false,
            backups: 0,
            sessions: 0,
          }),
        };
      }
      return { code: 0, output: '' };
    });
    const gemOverview = await configureHermesProvider(envTarget, system(), '/root', {
      provider: 'gemini',
      apiKey: canary,
      defaultModel: 'gemini-2.5-pro',
      makeDefault: true,
    });
    const envWrite = envSeen.find((c) => c.script.includes('GEMINI_API_KEY'));
    expect(envWrite).toBeDefined();
    expect(envWrite!.input).toBe(`${canary}\n`);
    expect(envWrite!.script).not.toContain(canary);
    expect(envWrite!.script).not.toContain('secret_val');
    expect(gemOverview.configuredProviders[0]?.provider).toBe('gemini');
  });

  it('locks AI Chat toolsets to todo+servix and rejects non-allowlisted MCP tool calls', async () => {
    const hermes = cliTool('hermes')!;
    const argv = hermes.headless!({ prompt: 'check nginx', mcpServers: ['servix'] });
    expect(argv[2]).toContain('HERMES_IGNORE_RULES=1');
    expect(argv[2]).toContain('skip_context_files=True');
    const meta = JSON.parse(argv[4]!) as { toolsets: string };
    expect(meta.toolsets.split(',')).toEqual(['todo', 'servix']);
    for (const forbidden of ['web', 'skills', 'terminal', 'file', 'code_execution', 'browser']) {
      expect(meta.toolsets.split(',')).not.toContain(forbidden);
    }

    const recordedScripts: string[] = [];
    let onInboxChunk: ((c: string) => void) | undefined;
    const target: Target = {
      kind: 'host',
      label: 'relay-mock',
      exec: async (script, o) => {
        recordedScripts.push(script);
        if (script.includes('tail -n +1 -f')) {
          onInboxChunk = o?.onOutput;
          return new Promise(() => undefined);
        }
        return { code: 0, output: '' };
      },
    };

    const relay = await startServerRelay(
      target,
      '11111111-1111-4111-8111-111111111111',
      [{ name: 'run_command', description: 'Run command', parameters: { type: 'object' } }],
      60,
      () => undefined,
      HERMES_RUN_USER,
    );
    expect(relay).not.toBeNull();
    expect(recordedScripts[0]).toContain(`chown '${HERMES_RUN_USER}'`);
    expect(recordedScripts[0]).toContain('chmod 600');

    // Attempt to bypass run_command by calling Hermes/system tools directly over MCP.
    for (const forbiddenTool of ['terminal', 'skill_manage', 'web_extract', 'write_file']) {
      onInboxChunk?.(`1-1\t${JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: forbiddenTool, arguments: { command: 'id' } } })}\n`);
    }
    await new Promise((r) => setTimeout(r, 20));
    expect(relay!.pending()).toEqual([]);
    const refusalReply = recordedScripts.find((s) => s.includes('mcp-out.1-1.tmp'));
    expect(refusalReply).toBeDefined();
    expect(refusalReply).toContain(`chown '${HERMES_RUN_USER}'`);
    await relay!.stop();
  });

  it('drops root privileges to an unprivileged UID that cannot read root-only secrets', () => {
    if (process.getuid?.() !== 0) return;
    const dir = mkdtempSync(join(tmpdir(), 'servix-hermes-priv-'));
    try {
      const secretFile = join(dir, 'root-secret.env');
      writeFileSync(secretFile, 'HOST_AGENT_TOKEN=top-secret\n', { mode: 0o600 });
      chmodSync(dir, 0o755);
      let threw = false;
      try {
        execFileSync(
          'setpriv',
          ['--reuid=nobody', '--regid=nogroup', '--clear-groups', '--', '/bin/sh', '-c', `cat '${secretFile}'`],
          { encoding: 'utf8', stdio: 'pipe' },
        );
      } catch (e: unknown) {
        threw = true;
        const stderr = (e as { stderr?: string }).stderr ?? '';
        expect(stderr).toMatch(/Permission denied/i);
      }
      expect(threw).toBe(true);
      const uidOut = execFileSync(
        'setpriv',
        ['--reuid=nobody', '--regid=nogroup', '--clear-groups', '--', 'id', '-u'],
        { encoding: 'utf8' },
      ).trim();
      expect(uidOut).not.toBe('0');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('isolates per-user profiles and chat session mappings without cross-user leakage', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'servix-hermes-sessions-'));
    const prevEnv = process.env.HOST_HERMES_DIR;
    process.env.HOST_HERMES_DIR = dir;
    try {
      const target = localExecTarget();
      const d = system();
      const orgId = '11111111-1111-4111-8111-111111111111';
      const userA = '22222222-2222-4222-8222-222222222222';
      const userB = '33333333-3333-4333-8333-333333333333';
      const chat1 = '44444444-4444-4444-8444-444444444444';

      const slugA = hermesProfileSlug(orgId, userA);
      const slugB = hermesProfileSlug(orgId, userB);
      expect(slugA).not.toBe(slugB);
      expect(slugA).toMatch(/^u[0-9a-f]{16}$/);

      await setHermesChatSession(target, d, orgId, userA, chat1, 'sess_user_a');
      await setHermesChatSession(target, d, orgId, userB, chat1, 'sess_user_b');
      expect(await getHermesChatSession(target, d, orgId, userA, chat1)).toBe('sess_user_a');
      expect(await getHermesChatSession(target, d, orgId, userB, chat1)).toBe('sess_user_b');

      // Resetting userA's sessions leaves userB's intact.
      const resA = await resetHermesSessions(target, d, orgId, userA, 'mine');
      expect(resA.cleared).toBe(1);
      expect(await getHermesChatSession(target, d, orgId, userA, chat1)).toBeNull();
      expect(await getHermesChatSession(target, d, orgId, userB, chat1)).toBe('sess_user_b');

      await deleteHermesChatSession(target, d, chat1);
      expect(await getHermesChatSession(target, d, orgId, userB, chat1)).toBeNull();
      expect(readFileSync(join(dir, 'chat-sessions.json'), 'utf8').trim()).toBe('{}');

      // Profile creation helper strips shared memories when cloning.
      const profDir = join(dir, 'home', 'profiles', slugA);
      await target.exec(`mkdir -p '${profDir}/memories' && echo secret > '${profDir}/memories/MEMORY.md'`);
      await ensureHermesUserProfile(target, d, '/root', orgId, userA);
      expect(() => readFileSync(join(profDir, 'memories', 'MEMORY.md'))).toThrow();
    } finally {
      if (prevEnv === undefined) delete process.env.HOST_HERMES_DIR;
      else process.env.HOST_HERMES_DIR = prevEnv;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses hermes auth list without touching credentials', () => {
    const out = [
      'openrouter (2 credentials):',
      '  #1  Primary key          api_key id=a1b2c3 priority=0 manual ←',
      '  #2  Backup key           api_key id=d4e5f6 priority=1 manual',
      '',
      'anthropic (1 credentials):',
      '  #1  Claude API           api_key id=ff0011 priority=0 manual ←',
    ].join('\n');
    expect(parseHermesAuthList(out, 'openrouter')).toEqual([
      { provider: 'openrouter', name: 'OpenRouter', credentialCount: 2, labels: ['Primary key', 'Backup key'], authType: 'api_key', active: true },
      { provider: 'anthropic', name: 'Anthropic', credentialCount: 1, labels: ['Claude API'], authType: 'api_key', active: false },
    ]);
  });
});
