// Author: RAUSHAN KUMAR CHAUDHARY
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VM_OS_FAMILIES } from '@servix/types';
import { describe, expect, it } from 'vitest';
import { OS_FAMILIES } from '../src/vm/os-families.js';
import { cpuList, groupBlockers, pciOfClass, pciOfPath, usbChoices } from '../src/vm/create-options.js';
import { pinUsb } from '../src/vm/usb-ports.js';
import { osFamily } from '../src/vm/domains.js';
import { domainXml, type DomainSpec } from '../src/vm/domain-xml.js';
import { newest, TEMPLATES } from '../src/vm/templates.js';

const BASE: DomainSpec = {
  name: 'dev',
  description: 'a <b> & "c"',
  osinfo: 'http://servix.local/linux/alpine',
  icon: null,
  webUi: null,
  kvm: true,
  windows: false,
  vcpus: 2,
  pinnedCpus: [],
  cpuMode: 'host-passthrough',
  migratable: null,
  topology: null,
  memoryMb: 1024,
  maxMemoryMb: 1024,
  machine: 'q35',
  firmware: 'bios',
  usbController: null,
  boot: { hd: 1, cdrom: 2, network: null },
  hyperv: false,
  clock: 'utc',
  balloon: true,
  disks: [{ path: '/pool/dev.qcow2', kind: 'file', format: 'qcow2', bus: 'virtio', cache: 'default' }],
  cdroms: [],
  shares: [],
  pci: [],
  multifunction: [],
  roms: {},
  sound: null,
  video: 'virtio',
  displays: null,
  videoMemoryMb: null,
  console: { protocol: 'vnc', port: null, password: null, keymap: null, copyPaste: false },
  nics: [{ kind: 'network', source: 'default', model: 'virtio', mac: null }],
  usb: [],
  inputs: [],
};

describe('new VM definition', () => {
  it('keeps what a plain VM had before the extra options', () => {
    const xml = domainXml(BASE);
    expect(xml).toContain('<description>a &lt;b&gt; &amp; &quot;c&quot;</description>');
    expect(xml).toContain('<os><type arch="x86_64" machine="q35">hvm</type><boot dev="hd"/><boot dev="cdrom"/></os>');
    expect(xml).toContain('<cpu mode="host-passthrough"/>');
    expect(xml).toContain('<graphics type="vnc" port="-1" autoport="yes" listen="127.0.0.1"/>');
    expect(xml).toContain('<interface type="network"><source network="default"/><model type="virtio"/></interface>');
    expect(xml.match(/pcie-root-port/g)).toHaveLength(14);
    expect(xml).toContain('<disk type="file" device="disk"><driver name="qemu" type="qcow2" discard="unmap"/><source file="/pool/dev.qcow2"/><target dev="vda" bus="virtio"/></disk>');
    expect(xml).toContain('<clock offset="utc"/>');
    expect(xml).toContain('<memballoon model="virtio"><stats period="10"/></memballoon>');
    for (const absent of ['cputune', 'hostdev', 'filesystem', 'memoryBacking', 'type="usb"', '<tpm', 'firmware', 'servix:vm', 'spice', 'vdagent', 'boot order', 'hyperv', '<sound', 'topology', 'evdev', 'device="cdrom"'])
      expect(xml).not.toContain(absent);
  });
  it('ties vCPUs to processors and keeps start and maximum memory apart', () => {
    const xml = domainXml({ ...BASE, pinnedCpus: [2, 6], migratable: false, maxMemoryMb: 4096 });
    expect(xml).toContain('<cputune><vcpupin vcpu="0" cpuset="2"/><vcpupin vcpu="1" cpuset="6"/></cputune>');
    expect(xml).toContain('<cpu mode="host-passthrough" migratable="off"/>');
    expect(xml).toContain('<memory unit="MiB">4096</memory>');
    expect(xml).toContain('<currentMemory unit="MiB">1024</currentMemory>');
  });
  it('builds an i440fx machine without PCIe slots, with the chosen firmware and USB controller', () => {
    const xml = domainXml({ ...BASE, machine: 'i440fx', firmware: 'uefi-tpm', usbController: 'xhci-qemu', cpuMode: 'emulated' });
    expect(xml).toContain('<os firmware="efi"><type arch="x86_64" machine="pc">hvm</type>');
    expect(xml).toContain('<loader readonly="yes" type="pflash"/>');
    expect(xml).not.toContain('pcie-root');
    expect(xml).toContain('model="qemu-xhci"');
    expect(xml).toContain('<tpm model="tpm-crb">');
    expect(xml).toContain('<model fallback="allow">qemu64</model>');
  });
  it('gives Windows Secure Boot firmware, and only on Q35 the mode it needs', () => {
    const win = { ...BASE, windows: true, firmware: 'uefi-tpm' as const, hyperv: true, clock: 'localtime' as const };
    expect(domainXml(win)).toContain('<hyperv mode="passthrough"/>');
    expect(domainXml(win)).toContain('<clock offset="localtime"/>');
    expect(domainXml(win)).toContain('<smm state="on"/>');
    expect(domainXml(win)).not.toContain('secure-boot');
    expect(domainXml({ ...win, machine: 'i440fx' })).not.toContain('<smm');
  });
  it('writes the screen, network card, share and passed-through devices', () => {
    const xml = domainXml({
      ...BASE,
      video: 'qxl',
      console: { protocol: 'vnc', port: 5950, password: 'a<b', keymap: 'en-us', copyPaste: false },
      nics: [{ kind: 'bridge', source: 'br0', model: 'e1000', mac: '52:54:00:f7:b5:c8' }],
      shares: [{ mode: 'virtiofs', path: '/mnt/user/data', tag: 'shares' }],
      pci: ['0000:01:00.1'],
      usb: [
        { id: '13fe:6700', optional: true, bootOrder: null },
        { id: '0bda:8153', optional: false, bootOrder: null },
      ],
    });
    expect(xml).toContain('<graphics type="vnc" port="5950" autoport="no" listen="127.0.0.1" keymap="en-us" passwd="a&lt;b"/>');
    expect(xml).toContain('<video><model type="qxl"/></video>');
    expect(xml).toContain('<interface type="bridge"><mac address="52:54:00:f7:b5:c8"/><source bridge="br0"/><model type="e1000"/></interface>');
    expect(xml).toContain('<memoryBacking><source type="memfd"/><access mode="shared"/></memoryBacking>');
    expect(xml).toContain('<filesystem type="mount" accessmode="passthrough"><driver type="virtiofs"/><source dir="/mnt/user/data"/><target dir="shares"/></filesystem>');
    expect(xml).toContain('<address domain="0x0000" bus="0x01" slot="0x00" function="0x1"/>');
    expect(xml).toContain('<source startupPolicy="optional"><vendor id="0x13fe"/><product id="0x6700"/></source>');
    expect(xml).toContain('<source><vendor id="0x0bda"/><product id="0x8153"/></source>');
  });
});

describe('new VM definition: icon, screen and start order', () => {
  it('keeps the chosen icon and web address in its own metadata', () => {
    const xml = domainXml({ ...BASE, icon: 'arch', webUi: 'http://[IP]:8080/?a=1&b=2' });
    expect(xml).toContain('<servix:vm xmlns:servix="https://techshan.app/xmlns/vm/1.0" icon="arch" webui="http://[IP]:8080/?a=1&amp;b=2"/>');
  });
  it('serves SPICE beside VNC, with the port given going to SPICE', () => {
    const xml = domainXml({ ...BASE, console: { protocol: 'spice', port: 5990, password: 'pw', keymap: null, copyPaste: true } });
    expect(xml).toContain('<graphics type="vnc" port="-1" autoport="yes" listen="127.0.0.1" passwd="pw"/>');
    expect(xml).toContain('<graphics type="spice" port="5990" autoport="no" listen="127.0.0.1" passwd="pw"><clipboard copypaste="yes"/></graphics>');
    expect(xml).toContain('<channel type="spicevmc">');
    expect(xml).not.toContain('qemu-vdagent');
  });
  it('gives VNC a clipboard channel when copy and paste is asked for', () => {
    const xml = domainXml({ ...BASE, console: { ...BASE.console, copyPaste: true } });
    expect(xml).toContain('<channel type="qemu-vdagent"><source><clipboard copypaste="yes"/></source>');
  });
  it('sets displays and video memory on QXL only', () => {
    expect(domainXml({ ...BASE, video: 'qxl', displays: 2, videoMemoryMb: 32 })).toContain('<model type="qxl" heads="2" ram="131072" vram="65536" vgamem="32768"/>');
    expect(domainXml({ ...BASE, video: 'virtio', displays: 2, videoMemoryMb: 32 })).toContain('<model type="virtio" heads="2"/>');
    expect(domainXml({ ...BASE, video: 'vga', displays: 2, videoMemoryMb: 32 })).toContain('<model type="vga"/>');
  });
  it('orders the start in <os>, leaving out devices without a place', () => {
    const xml = domainXml({ ...BASE, boot: { hd: 2, cdrom: null, network: 1 } });
    expect(xml).toContain('<boot dev="network"/><boot dev="hd"/></os>');
    expect(xml).not.toContain('<boot dev="cdrom"/>');
  });
  it('numbers the devices themselves once a USB device is started from, USB first', () => {
    const xml = domainXml({
      ...BASE,
      cdroms: [{ path: '/pool/a.iso' }],
      usb: [
        { id: '13fe:6700', optional: true, bootOrder: 2 },
        { id: '0bda:8153', optional: false, bootOrder: 1 },
        { id: '1a86:e229', optional: false, bootOrder: null },
      ],
    });
    expect(xml).not.toContain('<boot dev=');
    expect(xml).toContain('<product id="0x8153"/></source><boot order="1"/>');
    expect(xml).toContain('<product id="0x6700"/></source><boot order="2"/>');
    expect(xml).toContain('<product id="0xe229"/></source></hostdev>');
    expect(xml).toContain('<target dev="vda" bus="virtio"/><boot order="3"/>');
    expect(xml).toContain('<readonly/><boot order="4"/>');
  });
  it('keeps a graphics card and its sound output on one slot of the VM', () => {
    const spec = { ...BASE, pci: ['0000:01:00.0', '0000:01:00.1', '0000:00:1f.3'], multifunction: ['0000:01:00.0', '0000:01:00.1'] };
    const xml = domainXml(spec);
    expect(xml).toContain('<address type="pci" domain="0x0000" bus="0x0e" slot="0x00" function="0x0" multifunction="on"/>');
    expect(xml).toContain('<address type="pci" domain="0x0000" bus="0x0e" slot="0x00" function="0x1"/>');
    expect(xml.match(/<address type="pci"/g)).toHaveLength(2);
    expect(domainXml({ ...spec, machine: 'i440fx' })).toContain('bus="0x00" slot="0x10" function="0x1"/>');
  });
  it('gives an old system an IDE disk and CD drive on i440fx', () => {
    const xml = domainXml({ ...BASE, machine: 'i440fx', disks: [{ ...BASE.disks[0]!, bus: 'ide' }], cdroms: [{ path: '/pool/xp.iso' }] });
    expect(xml).toContain('<target dev="hda" bus="ide"/>');
    expect(xml).toContain('<target dev="hdc" bus="ide"/>');
  });
});

describe('templates', () => {
  it('have unique keys and system ids, and an ISO pattern that compiles', () => {
    expect(new Set(TEMPLATES.map((t) => t.key)).size).toBe(TEMPLATES.length);
    expect(new Set(TEMPLATES.map((t) => t.osinfo)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect(() => new RegExp(t.isoMatch, 'i')).not.toThrow();
  });
  it('find their own ISO among others, and not a neighbour\'s', () => {
    const match = (key: string, file: string) => new RegExp(TEMPLATES.find((t) => t.key === key)!.isoMatch, 'i').test(file);
    expect(match('ubuntu-24.04', 'ubuntu-24.04.5-live-server-amd64.iso')).toBe(true);
    expect(match('ubuntu-24.04', 'ubuntu-22.04.5-live-server-amd64.iso')).toBe(false);
    expect(match('ubuntu-desktop-24.04', 'ubuntu-24.04.5-live-server-amd64.iso')).toBe(false);
    expect(match('debian-13', 'debian-13.7.0-amd64-netinst.iso')).toBe(true);
    expect(match('debian-13', 'debian-12.15.0-amd64-netinst.iso')).toBe(false);
    expect(match('windows-10', 'Win10_22H2_English_x64.iso')).toBe(true);
    expect(match('windows-11', 'Win10_22H2_English_x64.iso')).toBe(false);
    expect(match('linux', 'anything.iso')).toBe(false);
  });
  it('follow a download page to the newest release', () => {
    const page = '<a href="9/">9/</a> <a href="41/">41/</a> <a href="42/">42/</a> <a href="test/">test/</a>';
    expect(newest(page, /\d+\//)).toBe('42/');
    expect(newest('debian-13.1.0-amd64-netinst.iso debian-13.10.0-amd64-netinst.iso debian-13.9.0-amd64-netinst.iso', /debian-13\.[\d.]+-amd64-netinst\.iso/)).toBe('debian-13.10.0-amd64-netinst.iso');
    expect(newest('nothing here', /x\d/)).toBeNull();
  });
  it('tell a system from an ISO or VM name', () => {
    expect(osFamily('alpine-virt-3.24.2-x86_64', 'vm1')).toBe('alpine');
    expect(osFamily('linuxmint-22.3-cinnamon-64bit', 'vm1')).toBe('mint');
    expect(osFamily('archlinux-x86_64', 'vm1')).toBe('arch');
    expect(osFamily('Rocky-10-latest-x86_64-minimal', 'vm1')).toBe('rocky');
    expect(osFamily('fedora-coreos-44-live-iso.x86_64', 'vm1')).toBe('coreos');
    expect(osFamily(null, 'win11')).toBe('windows');
    expect(osFamily('something', 'vm1')).toBe('linux');
    expect(osFamily(null, 'vm1')).toBe('other');
  });
});

describe('what the server offers a new VM', () => {
  it('reads sysfs processor lists', () => {
    expect(cpuList('0,8\n')).toEqual([0, 8]);
    expect(cpuList('0-3,8')).toEqual([0, 1, 2, 3, 8]);
    expect(cpuList('')).toEqual([]);
  });
  it('picks graphics and sound cards out of lspci', () => {
    const lspci = [
      '0000:00:00.0 "Host bridge [0600]" "Intel Corporation [8086]" "Host Bridge [191f]" -r07 -p00 "Dell [1028]" "Device [06b9]"',
      '0000:00:02.0 "VGA compatible controller [0300]" "Intel Corporation [8086]" "Skylake-S GT2 [HD Graphics 530] [1912]" -r06 -p00 "Dell [1028]" "Device [06b9]"',
      '0000:00:1f.3 "Audio device [0403]" "Intel Corporation [8086]" "HD Audio Controller [a170]" -r31 -p00 "Dell [1028]" "Device [06b9]"',
    ].join('\n');
    expect(pciOfClass(lspci, /^03/)).toEqual([{ address: '0000:00:02.0', name: 'Intel Corporation Skylake-S GT2 [HD Graphics 530]', functions: [], kind: 'gpu', group: null, inUse: false }]);
    expect(pciOfClass(lspci, /^0403/)).toEqual([{ address: '0000:00:1f.3', name: 'Intel Corporation HD Audio Controller', functions: [], kind: 'audio', group: null, inUse: false }]);
    const card = ['0000:01:00.0 "VGA compatible controller [0300]" "NVIDIA [10de]" "GTX [1c82]"', '0000:01:00.1 "Audio device [0403]" "NVIDIA [10de]" "HDMI Audio [0fb9]"'].join('\n');
    expect(pciOfClass(card, /^03/)[0]!.functions).toEqual(['0000:01:00.1']);
  });
  it('finds the PCI device a network card or drive of the server hangs off', () => {
    expect(pciOfPath('/host/sys/devices/pci0000:00/0000:00:1f.6/net/enp0s31f6')).toBe('0000:00:1f.6');
    expect(pciOfPath('/sys/devices/pci0000:00/0000:00:1c.0/0000:02:00.0/nvme/nvme0/nvme0n1')).toBe('0000:02:00.0');
    expect(pciOfPath('/sys/devices/pci0000:00/0000:00:14.0/usb1/1-3/1-3:1.0/net/wlx90de80880721')).toBe('0000:00:14.0');
    expect(pciOfPath('/sys/devices/virtual/net/br0')).toBeNull();
  });
  it('finds what keeps an IOMMU group from going to a VM', () => {
    const group = [
      { address: '0000:00:1f.0', cls: '0x060100', driver: 'lpc_ich' },
      { address: '0000:00:1f.2', cls: '0x010601', driver: 'ahci' },
      { address: '0000:00:1f.3', cls: '0x0c0500', driver: 'i801_smbus' },
    ];
    expect(groupBlockers(group, ['0000:00:1f.2']).map((m) => m.address)).toEqual(['0000:00:1f.0', '0000:00:1f.3']);
    // A bridge, a device with no driver and one already bound to vfio-pci do not; the chosen ones go along.
    const card = [
      { address: '0000:00:01.0', cls: '0x060400', driver: 'pcieport' },
      { address: '0000:01:00.0', cls: '0x030000', driver: 'nvidia' },
      { address: '0000:01:00.1', cls: '0x040300', driver: 'snd_hda_intel' },
      { address: '0000:01:00.2', cls: '0x0c0330', driver: null },
      { address: '0000:01:00.3', cls: '0x0c8000', driver: 'vfio-pci' },
    ];
    expect(groupBlockers(card, ['0000:01:00.0']).map((m) => m.address)).toEqual(['0000:01:00.1']);
    expect(groupBlockers(card, ['0000:01:00.0', '0000:01:00.1'])).toEqual([]);
  });
  it('tells two USB devices of the same model apart by the port they are plugged into', () => {
    expect(
      usbChoices({
        '1-1': { vendor: '0627', product: '0001', bus: 1, device: 2, name: 'QEMU USB Tablet' },
        '1-2.3': { vendor: '0627', product: '0001', bus: 1, device: 7, name: 'QEMU USB Mouse' },
        '2-1': { vendor: '13fe', product: '6700', bus: 2, device: 2, name: 'USB Disk' },
      }),
    ).toEqual([
      { id: '0627:0001@1-1', name: 'QEMU USB Tablet (USB port 1-1)' },
      { id: '0627:0001@1-2.3', name: 'QEMU USB Mouse (USB port 1-2.3)' },
      { id: '13fe:6700', name: 'USB Disk' },
    ]);
  });
  it('points a USB device given by its port at the device number it has there now', () => {
    const dev = (port: string, extra = '') =>
      `<hostdev mode='subsystem' type='usb' managed='yes'><source${extra}><vendor id='0x0627'/><product id='0x0001'/><address bus='1' device='3'/></source><alias name='ua-usbport-${port}'/><address type='usb' bus='0' port='1'/></hostdev>`;
    const xml = `<domain><devices>${dev('1-2_3')}<hostdev mode='subsystem' type='usb' managed='yes'><source><vendor id='0x13fe'/><product id='0x6700'/></source></hostdev></devices></domain>`;
    const mouse = { vendor: '0627', product: '0001', bus: 1, device: 9, name: 'QEMU USB Mouse' };
    const moved = pinUsb(xml, { '1-2.3': mouse });
    expect(moved.missing).toEqual([]);
    expect(moved.xml).toContain(`<address bus="1" device="9"/></source><alias name='ua-usbport-1-2_3'/><address type='usb' bus='0' port='1'/>`);
    expect(moved.xml).toContain(`<vendor id='0x13fe'/><product id='0x6700'/></source>`);
    // Not plugged in there (or another model is): said, unless the device is optional.
    expect(pinUsb(xml, {}).missing).toEqual(['0627:0001@1-2.3']);
    expect(pinUsb(xml, { '1-2.3': { ...mouse, product: '0002' } }).missing).toEqual(['0627:0001@1-2.3']);
    expect(pinUsb(dev('1-1', " startupPolicy='optional'"), {}).missing).toEqual([]);
  });
});

describe('an install run', () => {
  const install = { kernel: '/var/lib/libvirt/servix-install/dev/vmlinuz', initrd: '/var/lib/libvirt/servix-install/dev/initrd', cmdline: 'auto=true a&b ---', seed: '/var/lib/libvirt/servix-install/dev/seed.img' };
  it('starts from the installer’s kernel, carries the answers disk and ends instead of starting again', () => {
    const xml = domainXml({ ...BASE, cdroms: [{ path: '/pool/x.iso' }], uuid: '11111111-2222-3333-4444-555555555555', install });
    expect(xml).toContain('<uuid>11111111-2222-3333-4444-555555555555</uuid>');
    expect(xml).toContain(`<kernel>${install.kernel}</kernel><initrd>${install.initrd}</initrd><cmdline>auto=true a&amp;b ---</cmdline>`);
    expect(xml).not.toContain('<boot dev=');
    expect(xml).toContain(`<source file="${install.seed}"/><target dev="vdb" bus="virtio"/><readonly/>`);
    expect(xml).toContain('<on_reboot>destroy</on_reboot>');
  });
  it('starts from the ISO when the installer has no kernel of its own to start', () => {
    const xml = domainXml({ ...BASE, cdroms: [{ path: '/pool/x.iso' }], install: { ...install, kernel: null, initrd: null, cmdline: null } });
    expect(xml).toContain('<boot dev="cdrom"/><boot dev="hd"/>');
  });
  it('leaves the VM as it is defined untouched', () => {
    const xml = domainXml({ ...BASE, cdroms: [{ path: '/pool/x.iso' }] });
    expect(xml).toContain('<on_reboot>restart</on_reboot>');
    expect(xml).not.toContain('<kernel>');
    expect(xml).not.toContain('<uuid>');
  });
});

describe('what the installed agent can load', () => {
  // Only the packages under "dependencies" are installed with the agent. A value imported from any
  // other workspace package compiles and runs in development, and stops the agent on a real server.
  it('imports values from its own dependencies only', () => {
    const allowed = Object.keys(JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8')).dependencies);
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
      );
    const wrong = files(join(__dirname, '../src')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/^import (?!type\b)[^;]*? from '(@servix\/[\w-]+)';/gms)]
        .filter((m) => !allowed.includes(m[1]!))
        .map((m) => `${file}: ${m[1]}`),
    );
    expect(wrong).toEqual([]);
  });
  it('keeps its own list of systems the same as the shared one', () => {
    expect([...OS_FAMILIES]).toEqual([...VM_OS_FAMILIES]);
  });
});
