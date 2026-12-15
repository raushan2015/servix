// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import orca from '../src/cli-tools/orca.js';
import { aiProviderDefinition, CLI_TOOLS } from '../src/index.js';

describe('Orca', () => {
  it('is a server of its own: no sign-in, no answer in AI Chat', () => {
    expect(orca.server).toBe(true);
    expect(orca.commands.login).toBeNull();
    expect('headless' in orca).toBe(false);
    // Orca is the only server tool; all others are agent CLIs.
    expect(CLI_TOOLS.filter((t) => t.server).map((t) => t.key)).toEqual(['orca']);
  });

  it('is asked whether it runs in a way the host agent can quote (no single quote inside an argument)', () => {
    const s = orca.commands.status;
    expect(s.kind === 'command' && s.argv.every((a) => !a.includes("'"))).toBe(true);
  });

  it('installs as a service, and leaves an Orca alone that Servix did not install', () => {
    const install = orca.install[0];
    const script = install?.kind === 'script' ? install.command : '';
    expect(script).toContain('was not installed by Servix');
    expect(script).toContain('An Orca server that Servix did not install already runs');
    expect(script).toContain('/etc/systemd/system/servix-orca.service');
    expect(script).toContain('systemctl enable servix-orca.service');
    // What the service runs keeps its own variables for the time it runs; the folder is written in at install.
    expect(script).toContain('--pairing-address "\\$address"');
    expect(script).toContain('/app/resources/bin/orca-ide" serve --port 6768');
    expect(script).not.toContain('--no-sandbox');
    expect(script).not.toContain('xvfb-run');
    expect(orca.uninstall).toContain('systemctl disable --now servix-orca.service');
    expect(orca.uninstall).toContain('"$dir/app/resources/bin/orca-ide" ]; then rm -f "$HOME/.local/bin/orca-ide"');
    expect(script).toContain('techshan-orca');
  });

  it('gives every tool a latest source and non-interactive, update-safe installer/update commands', async () => {
    const { cliTool } = await import('../src/cli-tools/index.js');
    for (const t of CLI_TOOLS) {
      expect(t.latest, `${t.key} should define latest`).toBeDefined();
    }
    const claude = cliTool('claude-code')!;
    expect(claude.install[0]?.kind === 'script' && claude.install[0].command).toContain('CLAUDE_INSTALL_ALLOW_SUDO=1');
    expect(claude.install[0]?.kind === 'script' && claude.install[0].command).toContain('latest');
    expect(claude.update).toBe('claude install --force latest || claude update');

    const codex = cliTool('codex')!;
    expect(codex.install[0]?.kind).toBe('script');
    expect(codex.install[0]?.kind === 'script' && codex.install[0].command).toContain('CODEX_NON_INTERACTIVE=1');
    expect(codex.update).toBe('codex update');

    const agy = cliTool('antigravity-cli')!;
    expect(agy.install[0]?.kind === 'script' && agy.install[0].command).toContain('--dir "$tmp"');
    expect(agy.update).toBe('agy update');

    expect(cliTool('kiro-cli')!.install[0]?.kind === 'script' && cliTool('kiro-cli')!.install[0].command).toContain('--force');
    expect(cliTool('copilot-cli')!.install[1]?.kind === 'script' && cliTool('copilot-cli')!.install[1].command).toContain('PREFIX="$HOME/.local"');
    expect(cliTool('pi')!.update).toBe('pi update --self --no-approve');
    expect(cliTool('aider')!.update).toContain('uv tool install --force');
    expect(cliTool('hermes')!.update).toBe('hermes update --backup --yes --channel stable');
  });

  it('every tool that answers in AI Chat takes the conversation on standard input, never on its command line', () => {
    const secret = 'the-conversation-with-command-output';
    for (const t of CLI_TOOLS.filter((x) => x.headless)) {
      expect(t.headless!({ prompt: secret, systemPrompt: 'rules' }).join(' '), t.key).not.toContain(secret);
      expect(t.headlessInput?.({ prompt: secret, systemPrompt: 'rules' }), t.key).toContain(secret);
    }
  });

  it('registers all 20 CLI tools with unique keys/binaries, valid providers, and quote-safe status/logout argv', () => {
    expect(CLI_TOOLS).toHaveLength(20);
    expect(new Set(CLI_TOOLS.map((t) => t.key)).size).toBe(CLI_TOOLS.length);
    expect(new Set(CLI_TOOLS.map((t) => t.binary)).size).toBe(CLI_TOOLS.length);
    for (const t of CLI_TOOLS) {
      if (t.commands.status.kind === 'command') {
        expect(t.commands.status.argv.every((a) => !a.includes("'")), `${t.key} status argv`).toBe(true);
      }
      if (t.commands.logout) {
        expect(t.commands.logout.every((a) => !a.includes("'")), `${t.key} logout argv`).toBe(true);
      }
      if (t.providerKey) {
        const provider = aiProviderDefinition(t.providerKey);
        expect(provider, `${t.key} provider ${t.providerKey}`).toBeDefined();
        expect(provider?.subscription, `${t.key} provider subscription`).toBeDefined();
        // Both Google CLIs (`antigravity-cli` and `gemini-cli`) share the `google` provider.
        if (t.key !== 'gemini-cli') {
          expect(provider?.subscription?.cli, `${t.key} provider subscription.cli`).toBe(t.key);
        }
      }
    }
  });
});
