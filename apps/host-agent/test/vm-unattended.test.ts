// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { cpio } from '../src/vm/cpio.js';
import { TEMPLATES, templateList } from '../src/vm/templates.js';
import { UNATTENDED, unattendedPlan, type UnattendedContext } from '../src/vm/unattended.js';

const HASH = '$6$salt$hashhashhash';
const ctx = (over: Partial<UnattendedContext> = {}): UnattendedContext => ({
  hostname: 'dev-1',
  hash: HASH,
  label: 'Fedora-S-dvd-x86_64-44',
  exists: async () => false,
  ...over,
});

describe('cpio', () => {
  it('writes an archive the kernel unpacks behind an initrd', () => {
    const a = cpio({ '/preseed.cfg': 'abc' });
    expect(a.length % 512).toBe(0);
    const text = a.toString('latin1');
    expect(text.startsWith('070701')).toBe(true);
    // 110 bytes of header, the name without its leading slash, a NUL, padded to four; then the content.
    expect(text.slice(110, 122)).toBe('preseed.cfg\0');
    expect(text.slice(54, 62)).toBe('00000003');
    expect(text.slice(124, 127)).toBe('abc');
    expect(text).toContain('TRAILER!!!');
  });
});

describe('unattended installs', () => {
  it('has a recipe for every template it is offered on, and for no template that does not exist', () => {
    const keys = TEMPLATES.map((t) => t.key);
    for (const key of Object.keys(UNATTENDED)) expect(keys).toContain(key);
    expect(templateList().filter((t) => t.unattended).map((t) => t.key).sort()).toEqual(Object.keys(UNATTENDED).sort());
  });
  it('hands every installer the hash of the password and the name of the VM', async () => {
    for (const key of Object.keys(UNATTENDED)) {
      const plan = await unattendedPlan(key, ctx());
      const text = [...Object.values(plan.initrdFiles), ...Object.values(plan.seed?.files ?? {})].join('\n');
      expect(text, key).toContain(HASH);
      expect(text, key).toContain('dev-1');
      expect(!!plan.boot || !!plan.seed, key).toBe(true);
    }
  });
  it('takes Fedora’s release from the label of the ISO', async () => {
    const plan = await unattendedPlan('fedora-server', ctx());
    expect(plan.initrdFiles['ks.cfg']).toContain('repo=fedora-44&');
    expect(plan.boot!.cmdline).toBe('inst.stage2=hd:LABEL=Fedora-S-dvd-x86_64-44 inst.ks=file:/ks.cfg');
  });
  it('installs Enterprise Linux from the ISO when it carries the packages, else from the distribution’s server', async () => {
    expect((await unattendedPlan('rocky-9', ctx({ exists: async (p) => p === '/BaseOS' }))).initrdFiles['ks.cfg']).toMatch(/^cdrom$/m);
    expect((await unattendedPlan('rocky-9', ctx())).initrdFiles['ks.cfg']).toContain('https://dl.rockylinux.org/pub/rocky/9/BaseOS/x86_64/os/');
  });
});
