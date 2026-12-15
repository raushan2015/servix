// Author: RAUSHAN KUMAR CHAUDHARY
import { CLI_TOOLS, cliTool } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { describe, expect, it } from 'vitest';
import { familyOf } from '../src/runtime/families.js';
import { planInstall } from '../src/runtime/plan.js';

const all = (on: string[]) => Object.fromEntries(on.map((c) => [c, true]));
const system = (over: Partial<RuntimeDetection>): RuntimeDetection => ({
  target: 'host',
  os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu 24.04', version: '24.04', family: 'debian' },
  arch: 'x86_64',
  libc: 'glibc',
  packageManager: 'apt',
  immutableRoot: false,
  isRoot: true,
  toolsDir: '/opt/servix/tools',
  commands: all(['apt-get', 'bash', 'tar']),
  nodeVersion: null,
  ...over,
});

describe('OS families', () => {
  it.each([
    ['ubuntu', 'debian', 'debian'],
    ['pop', 'ubuntu debian', 'debian'],
    ['rocky', 'rhel centos fedora', 'rhel'],
    ['opensuse-tumbleweed', 'opensuse suse', 'suse'],
    ['endeavouros', 'arch', 'arch'],
    ['alpine', '', 'alpine'],
    ['slackware', '', 'slackware'],
    ['void', '', 'void'],
    ['nixos', '', 'nixos'],
    ['plan9', '', 'linux'],
  ])('%s (%s) → %s', (id, like, family) => expect(familyOf(id, like, { unraid: false, truenas: false })).toBe(family));

  it('recognises appliance OSes before os-release', () => {
    expect(familyOf('slackware', '', { unraid: true, truenas: false })).toBe('unraid');
    expect(familyOf('debian', '', { unraid: false, truenas: true })).toBe('truenas');
  });
});

describe('install plan', () => {
  it('Ubuntu: prerequisites with apt, the official Node build, then each CLI', () => {
    const p = planInstall(system({}), CLI_TOOLS);
    expect(p.blockers).toEqual([]);
    expect(p.methods).toEqual({
      'claude-code': 'script',
      codex: 'script',
      'antigravity-cli': 'script',
      'gemini-cli': 'npm',
      'copilot-cli': 'npm',
      pi: 'npm',
      hermes: 'script',
      opencode: 'npm',
      'cursor-cli': 'script',
      'qwen-code': 'npm',
      amp: 'npm',
      'kiro-cli': 'script',
      'kimi-cli': 'script',
      droid: 'script',
      auggie: 'npm',
      goose: 'script',
      'mistral-vibe': 'script',
      aider: 'script',
      crush: 'npm',
      orca: 'script',
    });
    expect(p.steps.map((s) => s.title)).toEqual([
      'Refresh apt package index',
      'Install curl, ca-certificates, xz with apt',
      'Install git, ripgrep, procps, gzip, unzip (optional)',
      'Check secure downloads (HTTPS)',
      'Install Node.js LTS (official build)',
      'Install Claude Code',
      'Install Codex CLI',
      'Install Antigravity CLI',
      'Install Gemini CLI',
      'Install Copilot CLI',
      'Install Pi',
      'Install Hermes Agent',
      'Install OpenCode',
      'Install Cursor CLI',
      'Install Qwen Code',
      'Install Amp',
      'Install Kiro CLI',
      'Install Kimi Code',
      'Install Factory Droid',
      'Install Auggie CLI',
      'Install Goose',
      'Install Mistral Vibe',
      'Install Aider',
      'Install Crush',
      'Install Orca',
      'Make the agents available in every terminal',
    ]);
    // Pi's own install line: no package scripts.
    // Hermes Agent: its own installer from NousResearch/hermes-agent on the stable channel, isolated under servix-hermes.
    expect(p.steps.find((s) => s.title === 'Install Hermes Agent')!.script).toContain('--channel stable --commit ');
    expect(p.steps.find((s) => s.title === 'Install Hermes Agent')!.script).toContain('--non-interactive --skip-browser --skip-computer-use');
    expect(p.steps.find((s) => s.title === 'Install Hermes Agent')!.script).toContain('config set auth.adopt_external_logins false');
    expect(p.steps.find((s) => s.title === 'Install Pi')!.script).toContain('npm install -g --include=optional --no-fund --no-audit --ignore-scripts @earendil-works/pi-coding-agent');
    expect(p.steps[1]!.script).toContain("install -y -q --no-install-recommends 'curl' 'ca-certificates' 'xz-utils'");
  });

  it('Alpine (musl): Node.js from apk instead of the official glibc build', () => {
    const p = planInstall(system({ os: { id: 'alpine', idLike: '', name: 'Alpine', version: '3.22', family: 'alpine' }, libc: 'musl', packageManager: 'apk', commands: all(['apk', 'tar', 'ca-certificates']) }), [cliTool('gemini-cli')!]);
    expect(p.steps.map((s) => s.title)).toContain('Install Node.js with apk');
    expect(p.steps.map((s) => s.title)).not.toContain('Install Node.js LTS (official build)');
  });

  it('keeps a new-enough Node and skips what is already there', () => {
    const p = planInstall(system({ commands: all(['apt-get', 'bash', 'tar', 'xz', 'curl', 'ca-certificates', 'git', 'rg', 'ps']), nodeVersion: 'v22.14.0' }), [cliTool('gemini-cli')!]);
    expect(p.steps.map((s) => s.title)).toEqual(['Check secure downloads (HTTPS)', 'Install Gemini CLI', 'Make the agents available in every terminal']);
  });

  it('Unraid without curl: explains instead of touching the RAM root', () => {
    const p = planInstall(system({ os: { id: 'unraid', idLike: '', name: 'Unraid 7.1', version: '7.1', family: 'unraid' }, packageManager: null, immutableRoot: true, commands: all(['bash', 'tar', 'xz']) }), [cliTool('claude-code')!]);
    expect(p.blockers.join(' ')).toMatch(/Unraid 7\.1 has no package manager .* curl, ca-certificates/);
  });

  it('Slackware brings curl libraries along and checks that curl runs', () => {
    const p = planInstall(system({ os: { id: 'slackware', idLike: '', name: 'Slackware 15.0', version: '15.0', family: 'slackware' }, packageManager: 'slackpkg', commands: all(['slackpkg', 'bash', 'tar', 'xz', 'ca-certificates']) }), [cliTool('claude-code')!]);
    const step = p.steps.find((s) => s.title.startsWith('Install curl'))!;
    expect(step.script).toContain("'curl' 'nghttp2' 'brotli' 'cyrus-sasl'");
    expect(step.script).toContain('curl --version');
  });

  it('a CLI that only ships on npm is blocked where no Node can be provided', () => {
    const p = planInstall(system({ arch: 'riscv64', packageManager: 'apt' }), [cliTool('gemini-cli')!]);
    expect(p.blockers.join(' ')).toMatch(/Gemini CLI: no install method works/);
  });
});

describe('an update, and the agents in every terminal', () => {
  const have = system({ commands: all(['apt-get', 'bash', 'tar', 'xz', 'curl', 'ca-certificates', 'git', 'rg', 'ps']), nodeVersion: 'v22.14.0' });

  it('brings a tool that is there to its newest release: its own command first, the installer or npm @latest otherwise', async () => {
    const { execFileSync } = await import('node:child_process');
    const p = planInstall(have, [cliTool('gemini-cli')!, cliTool('claude-code')!, cliTool('copilot-cli')!, cliTool('pi')!], true);
    expect(p.steps.map((s) => s.title)).toEqual(['Check secure downloads (HTTPS)', 'Update Node.js LTS (official build)', 'Update Gemini CLI', 'Update Claude Code', 'Update Copilot CLI', 'Update Pi', 'Make the agents available in every terminal']);
    expect(p.steps[2]!.script).toContain('npm install -g --include=optional --no-fund --no-audit @google/gemini-cli@latest');
    expect(p.steps[2]!.script).toContain('"$TOOLS/npm/bin/gemini" --version');
    expect(p.steps[2]!.script).toContain('rm -f "$HOME/.local/bin/gemini"');
    expect(p.steps[2]!.script).not.toContain('is already installed');
    expect(p.steps[3]!.script).toContain('if (claude install --force latest || claude update) && claude --version; then exit 0; fi');
    expect(p.steps[3]!.script).toContain('https://claude.ai/install.sh');
    expect(p.steps[4]!.script).toContain('"$TOOLS/npm/bin/copilot" version');
    expect(p.steps[4]!.script).toContain('Copilot CLI npm package failed');
    expect(p.steps[5]!.script).toContain('if (pi update --self --no-approve) && pi --version; then exit 0; fi');

    // Verify under dash /bin/sh with set -e that a failing own update falls through to the fallback installer instead of aborting.
    const out = execFileSync(
      '/bin/sh',
      [
        '-c',
        `set -e
if true; then
  if (false) && true; then exit 0; fi
  echo "fallback-reached"
fi
echo "reinstalled"`,
      ],
      { encoding: 'utf8' },
    );
    expect(out).toContain('fallback-reached');
    expect(out).toContain('reinstalled');
  });

  it('allows user-initiated startInstall updates while keeping DISABLE_AUTOUPDATER=1 in runtimeEnv', async () => {
    const { startInstall } = await import('../src/runtime/install.js');
    const { runtimeEnv } = await import('../src/runtime/paths.js');
    expect(runtimeEnv(have.toolsDir, '/root').DISABLE_AUTOUPDATER).toBe('1');
    const envs: Array<Record<string, string> | undefined> = [];
    const target = {
      kind: 'host' as const,
      label: 'test',
      exec: async (_script: string, o?: { env?: Record<string, string> }) => {
        envs.push(o?.env);
        return { code: 0, output: 'ok' };
      },
    };
    startInstall('00000000-0000-4000-8000-000000000001', target, have, [cliTool('claude-code')!], '/root', true);
    await new Promise((r) => setTimeout(r, 30));
    expect(envs.length).toBeGreaterThan(0);
    expect(envs[0]?.DISABLE_AUTOUPDATER).toBeUndefined();
  });

  it('brings Servix\'s own Node.js to the newest LTS patch (security releases), and leaves any other Node alone', () => {
    const step = planInstall(have, [cliTool('gemini-cli')!], true).steps.find((s) => s.title === 'Update Node.js LTS (official build)')!;
    expect(step.optional).toBe(true);
    expect(step.script).toContain('[ -x "$TOOLS/node/bin/node" ] ||');
    expect(step.script).toContain('[ "$have" = "$newest" ]');
    expect(step.script).toContain('sha256sum -c -');
    // Not on an install, not for script-only tools, not where no official build runs.
    expect(planInstall(have, [cliTool('gemini-cli')!]).steps.map((s) => s.title)).not.toContain('Update Node.js LTS (official build)');
    expect(planInstall(have, [cliTool('claude-code')!], true).steps.map((s) => s.title)).not.toContain('Update Node.js LTS (official build)');
    expect(planInstall({ ...have, libc: 'musl' }, [cliTool('gemini-cli')!], true).steps.map((s) => s.title)).not.toContain('Update Node.js LTS (official build)');
  });

  it('puts the agents on the PATH of every login shell, and leaves an appliance OS alone', () => {
    const last = planInstall(have, [cliTool('codex')!]).steps.at(-1)!;
    expect(last.optional).toBe(true);
    expect(last.script).toContain('/etc/profile.d/servix-agents.sh');
    const unraid = planInstall(system({ os: { id: 'unraid', idLike: '', name: 'Unraid 7.1', version: '7.1', family: 'unraid' }, packageManager: null, immutableRoot: true, commands: all(['bash', 'tar', 'xz', 'curl', 'ca-certificates']), nodeVersion: 'v22.14.0' }), [cliTool('codex')!]);
    expect(unraid.steps.map((s) => s.title)).not.toContain('Make the agents available in every terminal');
  });
});

describe('a newer release', async () => {
  const { latestRelease, newer } = await import('../src/runtime/latest.js');
  it('compares what the maker announces with what the program says of itself', () => {
    expect(newer('2.1.40', '2.1.38 (Claude Code)')).toBe(true);
    expect(newer('0.48.0', 'codex-cli 0.48.0')).toBe(false);
    expect(newer('1.9.0', '1.10.2')).toBe(false);
    expect(newer('0.22.0', 'Hermes Agent v0.21.6')).toBe(true);
    // A version line that cannot be read is never called out of date.
    expect(newer('1.2.3', 'unknown')).toBe(false);
  });

  it('extracts latest version from JSON fields, regex patterns, and plain-text endpoints', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL) => {
      const s = String(url);
      if (s.includes('manifests/linux_amd64.json')) return new Response(JSON.stringify({ version: '1.5.24' }), { status: 200 });
      if (s.includes('cursor.com/install')) return new Response('echo "Installing Cursor CLI 2026.12.02-8b70b6c..."', { status: 200 });
      if (s.includes('kimi-code/latest')) return new Response('2.9.0\n', { status: 200 });
      return new Response('', { status: 404 });
    }) as typeof fetch;
    try {
      expect(await latestRelease(cliTool('antigravity-cli')!, true)).toBe('1.5.24');
      expect(await latestRelease(cliTool('cursor-cli')!, true)).toBe('2026.12.02-8b70b6c');
      expect(await latestRelease(cliTool('kimi-cli')!, true)).toBe('2.9.0');
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('where the agents live', async () => {
  const { agentHome, runtimePath, toolsDir } = await import('../src/runtime/paths.js');
  it("root's own home, except where that is lost at a restart", () => {
    expect(agentHome('debian')).toBe('/root');
    expect(agentHome('unraid')).toBe('/mnt/user/appdata/servix/tools'.replace('/tools', '/home'));
    expect(toolsDir('unraid')).toBe('/mnt/user/appdata/servix/tools');
  });

  it('includes the native Servix Node directory (/opt/servix/node/bin) on PATH', () => {
    expect(runtimePath('debian').split(':')).toContain('/opt/servix/node/bin');
  });
});

describe('server tool installation verification', async () => {
  const { steps } = await import('../src/settings/tools/actions.js');
  const { TOOLS } = await import('../src/settings/tools/catalog.js');
  const { execFileSync } = await import('node:child_process');

  it('verifies the binary exists after running the install script and never reports a failed download as installed', () => {
    const docker = TOOLS.find((t) => t.key === 'docker')!;
    const tailscale = TOOLS.find((t) => t.key === 'tailscale')!;
    const dockerCmd = steps(docker, 'apt')!;
    const tailscaleCmd = steps(tailscale, 'apt')!;

    expect(dockerCmd).toContain('command -v docker >/dev/null 2>&1');
    expect(tailscaleCmd).toContain('command -v tailscale >/dev/null 2>&1');
    expect(dockerCmd).not.toMatch(/curl\s+-fsSL\s+https:\/\/get\.docker\.com\s*\|\s*sh/);
    expect(tailscaleCmd).not.toMatch(/curl\s+-fsSL\s+https:\/\/tailscale\.com\/install\.sh\s*\|\s*sh/);

    // Simulate a failed curl download: the command must exit non-zero instead of succeeding on empty stdin.
    const failedDownload = 's=$(false) && [ -n "$s" ] && printf \'%s\\n\' "$s" | sh';
    expect(() => execFileSync('/bin/sh', ['-c', failedDownload], { stdio: 'ignore' })).toThrow();
  });
});
