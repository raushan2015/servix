// Author: RAUSHAN KUMAR CHAUDHARY
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareNutInstall } from '../src/settings/tools/nut-install.js';

// Exercise the actual preparation shell with simulated command/file probes.
// No package manager or real systemctl is ever executed by these tests.
function prepare({
  existing = false,
  configured = false,
  masked = false,
  failMask = false,
  exit = 0,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'servix-nut-install-'));
  mkdirSync(join(root, 'system'));
  if (configured) writeFileSync(join(root, 'ups.conf'), '[existing-ups]');
  if (masked) writeFileSync(join(root, 'system/nut-monitor.service'), 'existing mask');
  const preparation = prepareNutInstall
    .replaceAll('/run/systemd/system', join(root, 'system'))
    .replaceAll('/etc/nut/ups.conf', join(root, 'ups.conf'))
    .replace('>/dev/null 2>&1 || true', '|| true');
  const script = `
command() { case "$*" in '-v apt-get') return 0;; '-v upsd') return ${existing ? 0 : 1};; *) return 1;; esac; }
systemctl() { printf '%s\\n' "$*"; ${failMask ? 'case "$*" in "mask --runtime nut-server.service") return 1;; esac;' : ''} return 0; }
${preparation}
exit ${exit}
`;
  try {
    return spawnSync('sh', ['-c', script], { encoding: 'utf8' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
describe('fresh NUT installation service preparation', () => {
  it('removes only temporary masks after installation succeeds', () => {
    const result = prepare({ masked: true });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('mask --runtime nut-server.service');
    expect(result.stdout).toContain('unmask --runtime nut-server.service');
    expect(result.stdout).not.toContain('nut-monitor.service');
  });
  it('cleans temporary masks when installation fails', () => {
    const result = prepare({ exit: 42 });
    expect(result.status, result.stderr).toBe(42);
    expect(result.stdout).toContain('unmask --runtime nut-driver-enumerator.service');
    expect(result.stdout).toContain('unmask --runtime nut-monitor.service');
  });
  it('cleans already-created masks when a subsequent mask fails', () => {
    const result = prepare({ failMask: true });
    expect(result.status, result.stderr).toBe(1);
    expect(result.stdout).toContain('unmask --runtime nut-driver-enumerator.service');
    expect(result.stdout).not.toContain('unmask --runtime nut-server.service');
  });
  it('does not mask or stop an existing NUT installation', () => {
    const result = prepare({ existing: true });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe('');
  });
  it('preserves an existing UPS configuration even when binaries are missing', () => {
    const result = prepare({ configured: true });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe('');
  });
});
