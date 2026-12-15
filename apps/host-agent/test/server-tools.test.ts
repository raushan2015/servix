// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { PACKAGE_MANAGERS } from '../src/runtime/package-managers/index.js';
import { steps } from '../src/settings/tools/actions.js';
import { TOOLS, toolPackages, toolSpec } from '../src/settings/tools/catalog.js';

describe('server tools multi-distro catalog', () => {
  it('defines unique keys and valid metadata for every tool', () => {
    const keys = TOOLS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const tool of TOOLS) {
      expect(tool.name.trim().length).toBeGreaterThan(0);
      expect(tool.description.trim().length).toBeGreaterThan(0);
      expect(tool.usedBy.trim().length).toBeGreaterThan(0);
      expect(tool.check.length).toBeGreaterThan(0);
    }
  });

  it('builds valid install and verification steps for every supported package manager', () => {
    for (const pm of PACKAGE_MANAGERS) {
      for (const tool of TOOLS) {
        const pkgs = toolPackages(tool, pm.key);
        if (pkgs === null) continue;
        const cmd = steps(tool, pm);
        expect(cmd.length).toBeGreaterThan(0);
        for (const check of tool.check) {
          for (const bin of check.split('|')) {
            expect(cmd).toContain(`command -v ${bin} >/dev/null 2>&1`);
          }
        }
      }
    }
  });

  it('maps distro-specific package names accurately across Linux families', () => {
    expect(toolPackages(toolSpec('shellcheck')!, 'apt')).toEqual(['shellcheck']);
    expect(toolPackages(toolSpec('shellcheck')!, 'dnf')).toEqual(['ShellCheck']);
    expect(toolPackages(toolSpec('shellcheck')!, 'xbps')).toEqual(['ShellCheck']);

    expect(toolPackages(toolSpec('python3')!, 'apt')).toEqual(['python3']);
    expect(toolPackages(toolSpec('python3')!, 'pacman')).toEqual(['python']);

    expect(toolPackages(toolSpec('dnsutils')!, 'apt')).toEqual(['bind9-dnsutils']);
    expect(toolPackages(toolSpec('dnsutils')!, 'dnf')).toEqual(['bind-utils']);
    expect(toolPackages(toolSpec('dnsutils')!, 'apk')).toEqual(['bind-tools']);
    expect(toolPackages(toolSpec('dnsutils')!, 'pacman')).toEqual(['bind']);

    expect(toolPackages(toolSpec('ping')!, 'apt')).toEqual(['iputils-ping']);
    expect(toolPackages(toolSpec('ping')!, 'apk')).toEqual(['iputils-ping']);
    expect(toolPackages(toolSpec('ping')!, 'dnf')).toEqual(['iputils']);
    expect(toolPackages(toolSpec('ping')!, 'pacman')).toEqual(['iputils']);

    expect(toolPackages(toolSpec('p7zip')!, 'apt')).toEqual(['7zip']);
    expect(toolPackages(toolSpec('p7zip')!, 'dnf')).toEqual(['p7zip']);
    expect(toolPackages(toolSpec('p7zip')!, 'pacman')).toEqual(['7zip']);
    expect(toolPackages(toolSpec('p7zip')!, 'apk')).toEqual(['7zip']);

    expect(toolPackages(toolSpec('auto-updates')!, 'apt')).toEqual(['unattended-upgrades']);
    expect(toolPackages(toolSpec('auto-updates')!, 'dnf')).toEqual(['dnf-automatic']);
    expect(toolPackages(toolSpec('auto-updates')!, 'yum')).toEqual(['yum-cron']);
    expect(toolPackages(toolSpec('auto-updates')!, 'pacman')).toBeNull();
    expect(toolPackages(toolSpec('auto-updates')!, 'apk')).toBeNull();

    expect(toolPackages(toolSpec('sendmail')!, 'apt')).toEqual(['msmtp-mta']);
    expect(toolPackages(toolSpec('sendmail')!, 'pacman')).toEqual(['msmtp-mta']);
    expect(toolPackages(toolSpec('sendmail')!, 'zypper')).toEqual(['msmtp-mta']);
    expect(toolPackages(toolSpec('sendmail')!, 'dnf')).toEqual(['msmtp']);
    expect(toolPackages(toolSpec('sendmail')!, 'apk')).toEqual(['msmtp']);

    expect(toolPackages(toolSpec('networkmanager')!, 'apt')).toEqual(['network-manager']);
    expect(toolPackages(toolSpec('networkmanager')!, 'dnf')).toEqual(['NetworkManager']);
    expect(toolPackages(toolSpec('networkmanager')!, 'pacman')).toEqual(['networkmanager']);
    expect(toolPackages(toolSpec('networkmanager')!, 'apk')).toEqual(['networkmanager', 'networkmanager-cli']);

    expect(toolPackages(toolSpec('swtpm')!, 'apt')).toEqual(['swtpm', 'swtpm-tools']);
    expect(toolPackages(toolSpec('swtpm')!, 'dnf')).toEqual(['swtpm', 'swtpm-tools']);
    expect(toolPackages(toolSpec('swtpm')!, 'pacman')).toEqual(['swtpm']);

    expect(toolSpec('virtiofsd')!.check[0]).toContain('/usr/libexec/virtiofsd');
  });
});
