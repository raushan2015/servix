// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { mergeNics, parseBoot, parseNics, withBoot } from '../src/vm/network-cards.js';

const XML = `<domain type="kvm">
  <os firmware="efi"><type arch="x86_64" machine="q35">hvm</type><boot dev="hd"/><boot dev="cdrom"/></os>
  <devices>
    <disk type="file" device="disk"><source file="/pool/a.qcow2"/><target dev="vda" bus="virtio"/></disk>
    <interface type="network"><mac address="52:54:00:AA:bb:01"/><source network="default" portid="x"/><model type="virtio"/></interface>
    <interface type="bridge"><mac address="52:54:00:aa:bb:02"/><source bridge="br0"/><model type="e1000e"/><link state="down"/></interface>
    <interface type="user"><mac address="52:54:00:aa:bb:03"/></interface>
  </devices>
</domain>`;

describe('VM network cards', () => {
  it('reads cards on networks and bridges, and leaves other kinds alone', () => {
    expect(parseNics(XML)).toEqual([
      {
        mac: '52:54:00:aa:bb:01',
        kind: 'network',
        source: 'default',
        model: 'virtio',
        linkUp: true,
      },
      { mac: '52:54:00:aa:bb:02', kind: 'bridge', source: 'br0', model: 'e1000e', linkUp: false },
    ]);
  });
  it('marks what waits for the next start on a running VM', () => {
    const [a, b] = parseNics(XML) as [
      ReturnType<typeof parseNics>[number],
      ReturnType<typeof parseNics>[number],
    ];
    const c = { ...a, mac: '52:54:00:aa:bb:09' };
    const merged = mergeNics(true, [a, b], [{ ...a, model: 'e1000' }, c]);
    expect(merged.map((n) => [n.mac.slice(-2), n.pending, n.model])).toEqual([
      ['01', 'change', 'e1000'],
      ['02', 'remove', 'e1000e'],
      ['09', 'add', 'virtio'],
    ]);
    expect(mergeNics(false, [], [a]).every((n) => n.pending === null)).toBe(true);
  });
});

describe('VM start order', () => {
  it('reads the order and the boot menu', () => {
    expect(parseBoot(XML)).toEqual({ order: ['hd', 'cdrom'], menu: false });
    expect(parseBoot('<domain><os><type>hvm</type></os></domain>')).toEqual({
      order: ['hd'],
      menu: false,
    });
  });
  it('reads an order numbered on the devices themselves', () => {
    const numbered = `<domain><os><type>hvm</type></os><devices>
      <disk type="file" device="disk"><target dev="vda"/><boot order="2"/></disk>
      <disk type="file" device="cdrom"><target dev="sda"/><boot order="1"/></disk>
      <interface type="network"><mac address="52:54:00:00:00:01"/><boot order="3"/></interface></devices></domain>`;
    expect(parseBoot(numbered).order).toEqual(['cdrom', 'hd', 'network']);
    // Written back, the numbers are gone and <os> carries the order.
    const next = withBoot(numbered, ['network', 'hd'], true);
    expect(next).not.toContain('boot order=');
    expect(parseBoot(next)).toEqual({ order: ['network', 'hd'], menu: true });
  });
  it('replaces the order and keeps the rest of <os>', () => {
    const next = withBoot(XML, ['cdrom'], false);
    expect(next).toContain(
      '<os firmware="efi"><type arch="x86_64" machine="q35">hvm</type><boot dev="cdrom"/></os>',
    );
    expect(parseNics(next)).toHaveLength(2);
  });
});

describe('container shell', () => {
  it('asks for a terminal and takes only a plain user name', async () => {
    const { shellExec } = await import('../src/docker/shell.js');
    expect(shellExec(null, 80, 24)).toMatchObject({ Tty: true, AttachStdin: true, Env: expect.arrayContaining(['COLUMNS=80', 'LINES=24']) });
    expect(shellExec('www-data:www-data', 80, 24).User).toBe('www-data:www-data');
    expect(() => shellExec('root; rm -rf /', 80, 24)).toThrow();
  });
});
