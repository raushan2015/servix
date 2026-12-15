// Author: RAUSHAN KUMAR CHAUDHARY
import { cliTool, HERMES_RUN_USER } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { describe, expect, it } from 'vitest';
import {
  approveHermesPairing,
  controlHermesGateway,
  getHermesMessaging,
  revokeHermesPairing,
  stopAndRemoveHermesGatewayShell,
  testHermesPlatform,
  updateHermesPlatform,
} from '../src/runtime/hermes-messaging.js';
import { uninstall } from '../src/runtime/install.js';
import type { ExecOptions, ExecResult, Target } from '../src/runtime/target.js';

const system = (over: Partial<RuntimeDetection> = {}): RuntimeDetection => ({
  target: 'host',
  os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu 26.04', version: '26.04', family: 'debian' },
  arch: 'x86_64',
  libc: 'glibc',
  packageManager: 'apt',
  immutableRoot: false,
  isRoot: true,
  toolsDir: '/opt/servix/tools',
  commands: { curl: true, git: true, bash: true },
  nodeVersion: 'v24.0.0',
  ...over,
});

function mockTarget(fn: (script: string, o?: ExecOptions) => ExecResult | Promise<ExecResult>): Target {
  return { kind: 'host', label: 'mock', exec: async (s, o) => fn(s, o) };
}

describe('Hermes Messaging Gateway runtime', () => {
  it('returns not-installed overview cleanly when hermes is missing', async () => {
    const calls: string[] = [];
    const target = mockTarget((script) => {
      calls.push(script);
      if (script.includes('hermes --version')) return { code: 1, output: '' };
      if (script.includes('systemd:')) return { code: 0, output: 'systemd:0' };
      return { code: 1, output: '' };
    });
    const ov = await getHermesMessaging(target, system(), '/root');
    expect(ov.installed).toBe(false);
    expect(ov.gateway.serviceBackend).toBe('systemd');
    expect(ov.platforms).toEqual([]);
  });

  it('passes secrets strictly on stdin and runs Python helper under servix-hermes', async () => {
    let sawStdinSecret = '';
    let sawScript = '';
    const target = mockTarget((script, o) => {
      if (script.includes('systemd:')) return { code: 0, output: 'systemd:1' };
      sawScript = script;
      sawStdinSecret = o?.input?.toString('utf8') ?? '';
      return {
        code: 0,
        output: JSON.stringify({
          ok: true,
          overview: {
            installed: true,
            broken: false,
            gateway: { running: false, pid: null, state: null, serviceInstalled: true, serviceBackend: 'systemd', uptimeSeconds: null, startedAt: null, updatedAt: null, exitReason: null, logTail: [] },
            platforms: [{ id: 'telegram', name: 'Telegram', description: '', docsUrl: '', enabled: true, configured: true, state: 'gateway_stopped', errorCode: null, errorMessage: null, updatedAt: null, homeChannel: null, envVars: [] }],
            availableCatalog: [],
            pendingPairings: [],
            approvedPairings: [],
          },
        }),
      };
    });

    const ov = await updateHermesPlatform(target, system(), '/root', 'telegram', {
      enabled: true,
      env: { TELEGRAM_BOT_TOKEN: '123456:SECRET_TOKEN_XYZ', TELEGRAM_ALLOWED_USERS: '1001,1002' },
      clearEnv: [],
      autoRestart: false,
    });
    expect(ov.platforms[0]?.id).toBe('telegram');
    expect(sawScript).toContain(HERMES_RUN_USER);
    expect(sawScript).not.toContain('SECRET_TOKEN_XYZ');
    expect(sawStdinSecret).toContain('SECRET_TOKEN_XYZ');
  });

  it('manages systemd on Linux and detached servix-hermes daemon on Unraid', async () => {
    const scripts: string[] = [];
    const target = mockTarget((script) => {
      scripts.push(script);
      if (script.includes('systemd:')) return { code: 0, output: 'process:0' };
      if (script.includes('hermes --print-runtime-command')) {
        return {
          code: 0,
          output: JSON.stringify({
            ok: true,
            overview: {
              installed: true,
              broken: false,
              gateway: { running: true, pid: 4321, state: 'running', serviceInstalled: false, serviceBackend: 'process', uptimeSeconds: 2, startedAt: '1', updatedAt: null, exitReason: null, logTail: [] },
              platforms: [],
              availableCatalog: [],
              pendingPairings: [],
              approvedPairings: [],
            },
          }),
        };
      }
      return { code: 0, output: '' };
    });

    const ov = await controlHermesGateway(target, system({ os: { id: 'unraid', idLike: 'slackware', name: 'Unraid', version: '7.0', family: 'unraid' } }), '/mnt/user/appdata/servix/home', 'start');
    expect(ov.gateway.running).toBe(true);
    expect(scripts[0]).toContain('gateway run --replace');
    expect(scripts[0]).toContain(HERMES_RUN_USER);
    expect(scripts[0]).toContain('servix-hermes-gateway.service');
  });

  it('handles platform test and pairing approve/revoke via stdin payloads', async () => {
    const inputs: string[] = [];
    const target = mockTarget((script, o) => {
      if (script.includes('systemd:')) return { code: 0, output: 'systemd:1' };
      inputs.push(o?.input?.toString('utf8') ?? '');
      return { code: 0, output: JSON.stringify({ ok: true, message: 'Approved user 42 on telegram.', state: 'connected', authPosture: 'pairing' }) };
    });

    const testRes = await testHermesPlatform(target, system(), '/root', 'telegram');
    expect(testRes.ok).toBe(true);
    expect(testRes.authPosture).toBe('pairing');

    const appRes = await approveHermesPairing(target, system(), '/root', { platform: 'telegram', code: 'ABCD2345' });
    expect(appRes.ok).toBe(true);
    expect(inputs[1]).toContain('pairing_approve');

    const revRes = await revokeHermesPairing(target, system(), '/root', { platform: 'telegram', userId: '42' });
    expect(revRes.ok).toBe(true);
    expect(inputs[2]).toContain('pairing_revoke');
  });

  it('tears down servix-hermes-gateway service when uninstalling Hermes', async () => {
    let seen = '';
    const target = mockTarget((script) => {
      seen = script;
      return { code: 0, output: 'Hermes Agent was removed' };
    });
    const r = await uninstall(target, system(), cliTool('hermes')!, '/root');
    expect(r.ok).toBe(true);
    expect(seen).toContain('servix-hermes-gateway.service');
    expect(stopAndRemoveHermesGatewayShell('/var/lib/servix/hermes')).toContain('hermes gateway stop');
  });

  it('extracts install path from --print-runtime-command for pre-existing host installs', async () => {
    let seenScript = '';
    const target = mockTarget((script) => {
      if (script.includes('hermes --version')) return { code: 0, output: '0.23.6' };
      if (script.includes('systemd:')) return { code: 0, output: 'systemd:0' };
      seenScript = script;
      return {
        code: 0,
        output: JSON.stringify({
          ok: true,
          overview: {
            installed: true,
            broken: false,
            gateway: { running: false, pid: null, state: null, serviceInstalled: false, serviceBackend: 'systemd', uptimeSeconds: null, startedAt: null, updatedAt: null, exitReason: null, logTail: [] },
            platforms: [],
            availableCatalog: [],
            pendingPairings: [],
            approvedPairings: [],
          },
        }),
      };
    });
    const ov = await getHermesMessaging(target, system(), '/root');
    expect(ov.installed).toBe(true);
    expect(seenScript).toContain('sys.path.insert(0,');
    expect(seenScript).toContain('use_sandbox=0');
    expect(seenScript).toContain('eff_home=\'/root/.hermes\'');
  });
});
