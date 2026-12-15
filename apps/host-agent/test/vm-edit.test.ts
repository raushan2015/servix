// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { startsByAgent, withoutAgentStart } from '../src/vm/autostart.js';
import { domainXml, type DomainSpec } from '../src/vm/domain-xml.js';
import { keptFrom, parseConfig } from '../src/vm/vm-config.js';
import { elements } from '../src/vm/xml-tree.js';

const BASE: DomainSpec = {
  name: 'dev',
  description: '',
  osinfo: 'http://servix.local/linux/alpine',
  icon: null,
  webUi: null,
  kvm: true,
  windows: false,
  vcpus: 4,
  pinnedCpus: [],
  cpuMode: 'host-passthrough',
  migratable: null,
  topology: null,
  memoryMb: 2048,
  maxMemoryMb: 2048,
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
  nics: [{ kind: 'network', source: 'default', model: 'virtio', mac: '52:54:00:00:00:01' }],
  usb: [],
  inputs: [],
};

const HOST = {
  gpus: [{ address: '0000:01:00.0', name: 'NVIDIA GTX', functions: ['0000:01:00.1'], kind: 'gpu' as const, group: 1, inUse: false }],
  audio: [
    { address: '0000:01:00.1', name: 'NVIDIA HDMI', functions: ['0000:01:00.0'], kind: 'audio' as const, group: 1, inUse: false },
    { address: '0000:00:1f.3', name: 'Intel HDA', functions: [], kind: 'audio' as const, group: 2, inUse: false },
  ],
};

/** A VM as `virsh dumpxml --inactive` prints it, made by another tool (quotes made double, as dumpxml() does). */
const OTHER = `<domain type="kvm" xmlns:qemu="http://libvirt.org/schemas/domain/qemu/1.0">
  <name>win</name>
  <uuid>93ed2888-ec39-4c1d-9187-e2bd269f7673</uuid>
  <title>Gaming</title>
  <description>Windows &amp; games</description>
  <metadata>
    <libosinfo:libosinfo xmlns:libosinfo="http://libosinfo.org/xmlns/libvirt/domain/1.0"><libosinfo:os id="http://microsoft.com/win/11"/></libosinfo:libosinfo>
    <vmtemplate xmlns="unraid" name="Windows 11"/>
  </metadata>
  <memory unit="KiB">8388608</memory>
  <currentMemory unit="KiB">4194304</currentMemory>
  <vcpu placement="static">4</vcpu>
  <cputune><vcpupin vcpu="0" cpuset="2"/><vcpupin vcpu="1" cpuset="6"/><vcpupin vcpu="2" cpuset="3"/><vcpupin vcpu="3" cpuset="7"/><emulatorpin cpuset="0"/></cputune>
  <os firmware="efi">
    <type arch="x86_64" machine="pc-q35-10.2">hvm</type>
    <loader readonly="yes" secure="yes" type="pflash">/usr/share/OVMF/OVMF_CODE_4M.ms.fd</loader>
    <nvram template="/usr/share/OVMF/OVMF_VARS_4M.ms.fd">/var/lib/libvirt/qemu/nvram/win_VARS.fd</nvram>
    <boot dev="cdrom"/>
    <boot dev="hd"/>
    <bootmenu enable="yes" timeout="3000"/>
  </os>
  <features><acpi/><apic/><hyperv mode="custom"><relaxed state="on"/><vapic state="on"/></hyperv><kvm><hidden state="on"/></kvm><vmport state="off"/><smm state="on"/></features>
  <cpu mode="host-passthrough" check="none" migratable="off"><topology sockets="1" dies="1" clusters="1" cores="2" threads="2"/><cache mode="passthrough"/><feature policy="require" name="topoext"/></cpu>
  <clock offset="localtime"><timer name="hypervclock" present="yes"/></clock>
  <on_poweroff>destroy</on_poweroff>
  <on_reboot>restart</on_reboot>
  <on_crash>destroy</on_crash>
  <pm><suspend-to-mem enabled="no"/></pm>
  <devices>
    <emulator>/usr/bin/qemu-system-x86_64</emulator>
    <disk type="file" device="disk">
      <driver name="qemu" type="raw" cache="writeback" discard="unmap"/>
      <source file="/mnt/user/domains/win/vdisk1.img"/>
      <target dev="hdc" bus="sata"/>
      <address type="drive" controller="0" bus="0" target="0" unit="2"/>
    </disk>
    <disk type="block" device="disk">
      <driver name="qemu" type="raw" cache="none"/>
      <source dev="/dev/disk/by-id/ata-Samsung_SSD_870_S5"/>
      <target dev="vdb" bus="virtio"/>
      <address type="pci" domain="0x0000" bus="0x05" slot="0x00" function="0x0"/>
    </disk>
    <disk type="network" device="disk"><source protocol="nbd" name="x"><host name="nas"/></source><target dev="vdc" bus="virtio"/></disk>
    <disk type="file" device="cdrom">
      <driver name="qemu" type="raw"/>
      <source file="/mnt/user/isos/Win11.iso"/>
      <target dev="sda" bus="sata"/>
      <readonly/>
      <address type="drive" controller="0" bus="0" target="0" unit="0"/>
    </disk>
    <disk type="file" device="cdrom">
      <driver name="qemu" type="raw"/>
      <source file="/mnt/user/isos/virtio-win.iso"/>
      <target dev="sdb" bus="sata"/>
      <readonly/>
    </disk>
    <controller type="usb" index="0" model="qemu-xhci" ports="15"><address type="pci" domain="0x0000" bus="0x02" slot="0x00" function="0x0"/></controller>
    <controller type="pci" index="0" model="pcie-root"/>
    <controller type="pci" index="1" model="pcie-root-port"><model name="pcie-root-port"/><target chassis="1" port="0x10"/><address type="pci" domain="0x0000" bus="0x00" slot="0x02" function="0x0" multifunction="on"/></controller>
    <controller type="pci" index="7" model="pcie-root-port"><model name="pcie-root-port"/><target chassis="7" port="0x16"/><address type="pci" domain="0x0000" bus="0x00" slot="0x02" function="0x6"/></controller>
    <controller type="sata" index="0"><address type="pci" domain="0x0000" bus="0x00" slot="0x1f" function="0x2"/></controller>
    <interface type="bridge">
      <mac address="52:54:00:AA:BB:CC"/>
      <source bridge="br0"/>
      <model type="virtio-net"/>
      <address type="pci" domain="0x0000" bus="0x01" slot="0x00" function="0x0"/>
    </interface>
    <interface type="direct"><mac address="52:54:00:aa:bb:dd"/><source dev="eno1" mode="bridge"/><model type="virtio"/></interface>
    <serial type="pty"><target type="isa-serial" port="0"><model name="isa-serial"/></target></serial>
    <console type="pty"><target type="serial" port="0"/></console>
    <channel type="unix"><target type="virtio" name="org.qemu.guest_agent.0"/><address type="virtio-serial" controller="0" bus="0" port="1"/></channel>
    <input type="tablet" bus="usb"><address type="usb" bus="0" port="1"/></input>
    <input type="mouse" bus="ps2"/>
    <input type="evdev"><source dev="/dev/input/by-id/usb-Logitech-event-kbd" grab="all" repeat="on" grabToggle="ctrl-ctrl"/></input>
    <graphics type="vnc" port="5901" autoport="no" listen="127.0.0.1" keymap="de" passwd="secret"><listen type="address" address="127.0.0.1"/></graphics>
    <audio id="1" type="none"/>
    <sound model="ich9"><address type="pci" domain="0x0000" bus="0x00" slot="0x1b" function="0x0"/></sound>
    <video><model type="qxl" ram="65536" vram="65536" vgamem="32768" heads="2" primary="yes"/><address type="pci" domain="0x0000" bus="0x00" slot="0x01" function="0x0"/></video>
    <hostdev mode="subsystem" type="pci" managed="yes">
      <source><address domain="0x0000" bus="0x01" slot="0x00" function="0x0"/></source>
      <rom file="/mnt/user/vbios/gtx.rom"/>
      <address type="pci" domain="0x0000" bus="0x07" slot="0x00" function="0x0" multifunction="on"/>
    </hostdev>
    <hostdev mode="subsystem" type="pci" managed="yes">
      <source><address domain="0x0000" bus="0x01" slot="0x00" function="0x1"/></source>
      <address type="pci" domain="0x0000" bus="0x07" slot="0x00" function="0x1"/>
    </hostdev>
    <hostdev mode="subsystem" type="pci" managed="yes">
      <source><address domain="0x0000" bus="0x03" slot="0x00" function="0x0"/></source>
      <address type="pci" domain="0x0000" bus="0x06" slot="0x00" function="0x0"/>
    </hostdev>
    <hostdev mode="subsystem" type="usb" managed="yes"><source startupPolicy="optional"><vendor id="0x046d"/><product id="0xc52b"/></source><boot order="1"/><address type="usb" bus="0" port="3"/></hostdev>
    <hostdev mode="subsystem" type="usb" managed="yes"><source><address bus="1" device="4"/></source></hostdev>
    <filesystem type="mount" accessmode="passthrough"><source dir="/mnt/user/data"/><target dir="data"/><address type="pci" domain="0x0000" bus="0x04" slot="0x00" function="0x0"/></filesystem>
    <watchdog model="itco" action="reset"/>
    <memballoon model="none"/>
    <tpm model="tpm-crb"><backend type="emulator" version="2.0"/></tpm>
  </devices>
  <qemu:commandline><qemu:arg value="-cpu"/></qemu:commandline>
</domain>`;

const EXTRA = { autostart: true, running: false, capacities: { hdc: 64 * 1024 ** 3, vdb: 500 * 1024 ** 3 } };

describe('reading XML', () => {
  it('finds the elements directly inside, with the same name nested in itself', () => {
    const els = elements('<a x="1"><b/><a y="2"><a/></a></a><!-- c --><d>t</d>');
    expect(els.map((e) => e.name)).toEqual(['a', 'd']);
    expect(els[0]!.attrs).toEqual({ x: '1' });
    expect(elements(els[0]!.inner).map((e) => e.raw)).toEqual(['<b/>', '<a y="2"><a/></a>']);
    expect(els[1]!.inner).toBe('t');
  });
});

describe('Edit VM: a definition read back into the form', () => {
  const c = parseConfig(OTHER, HOST, EXTRA);
  it('reads processor, memory, machine and firmware', () => {
    expect(c).toMatchObject({
      name: 'win',
      description: 'Windows & games',
      vcpus: 4,
      memoryMb: 4096,
      maxMemoryMb: 8192,
      pinnedCpus: [2, 6, 3, 7],
      topology: { sockets: 1, cores: 2, threads: 2 },
      cpuMode: 'host-passthrough',
      migratable: false,
      machine: 'q35',
      firmware: 'uefi-tpm',
      usbController: 'xhci-qemu',
      bootOrder: { cdrom: 1, hd: 2 },
      hyperv: true,
      clock: 'localtime',
      balloon: false,
      autostart: true,
    });
  });
  it('reads the screen and the passed-through devices, a graphics card with its sound as one card', () => {
    expect(c).toMatchObject({ consoleProtocol: 'vnc', vncPort: 5901, vncPassword: 'secret', keymap: 'de', video: 'qxl', displays: 2, videoMemoryMb: 32, soundModel: 'ich9' });
    expect(c.gpus).toEqual([{ address: '0000:01:00.0', rom: '/mnt/user/vbios/gtx.rom', multifunction: true }]);
    expect(c.sounds).toEqual([]);
    expect(c.pciDevices).toEqual(['0000:03:00.0']);
    expect(c.usbDevices).toEqual([{ id: '046d:c52b', optional: true, bootOrder: 1 }]);
    expect(c.inputs).toEqual(['/dev/input/by-id/usb-Logitech-event-kbd']);
  });
  it('reads disks, CD drives, network cards and shares the form knows', () => {
    expect(c.disks).toEqual([
      { target: 'hdc', path: '/mnt/user/domains/win/vdisk1.img', kind: 'file', bus: 'sata', cache: 'writeback', capacity: 64 * 1024 ** 3 },
      { target: 'vdb', path: '/dev/disk/by-id/ata-Samsung_SSD_870_S5', kind: 'device', bus: 'virtio', cache: 'none', capacity: 500 * 1024 ** 3 },
    ]);
    expect(c.cdroms).toEqual(['/mnt/user/isos/Win11.iso', '/mnt/user/isos/virtio-win.iso']);
    expect(c.nics).toEqual([{ kind: 'bridge', source: 'br0', model: 'virtio-net', mac: '52:54:00:aa:bb:cc' }]);
    expect(c.shares).toEqual([{ mode: '9p', path: '/mnt/user/data', tag: 'data' }]);
  });
});

describe('Edit VM: what of the old definition stays', () => {
  const old = parseConfig(OTHER, HOST, EXTRA);
  const same = { machine: 'q35', firmware: 'uefi-tpm', cpuMode: 'host-passthrough', clock: 'localtime', hyperv: true, shares: old.shares, multifunction: ['0000:01:00.0', '0000:01:00.1'] } as const;
  const kept = keptFrom(OTHER, old, { ...same, multifunction: [...same.multifunction] });
  it('keeps what the form has no field for', () => {
    expect(kept.domainAttrs).toBe(' xmlns:qemu="http://libvirt.org/schemas/domain/qemu/1.0"');
    expect(kept.top).toContain('<title>Gaming</title>');
    expect(kept.top).toContain('<pm>');
    expect(kept.top).toContain('<qemu:commandline>');
    expect(kept.metadata).toBe('<vmtemplate xmlns="unraid" name="Windows 11"/>');
    expect(kept.features).toBe('<kvm><hidden state="on"/></kvm><vmport state="off"/><smm state="on"/>');
    expect(kept.hyperv).toContain('<relaxed state="on"/>');
    expect(kept.cpu).toBe('<cache mode="passthrough"/><feature policy="require" name="topoext"/>');
    expect(kept.cputune).toBe('<emulatorpin cpuset="0"/>');
    expect(kept.clock).toContain('hypervclock');
    for (const d of ['<disk type="network"', '<interface type="direct"', '<serial', '<console', '<watchdog', '<source><address bus="1" device="4"/>', '<tpm'])
      expect(kept.devices).toContain(d);
    for (const d of ['<emulator', '<graphics', '<video', '<sound', 'guest_agent', '<input', '<memballoon', '<audio', 'device="cdrom"', 'type="pci" managed', '<filesystem'])
      expect(kept.devices).not.toContain(d);
  });
  it('keeps the firmware, the exact machine and where each device sat', () => {
    expect(kept.machineType).toBe('pc-q35-10.2');
    expect(kept.os!.attrs).toBe(' firmware="efi"');
    expect(kept.os!.inner).toContain('/var/lib/libvirt/qemu/nvram/win_VARS.fd</nvram>');
    expect(kept.os!.inner).toContain('<bootmenu enable="yes" timeout="3000"/>');
    expect(kept.os!.inner).not.toContain('<boot dev');
    expect(kept.controllers).toContain('index="7"');
    expect(kept.controllers).not.toContain('type="usb"');
    expect(kept.addresses['disk:sata:/mnt/user/domains/win/vdisk1.img']).toContain('unit="2"');
    expect(kept.addresses['nic:52:54:00:aa:bb:cc']).toContain('bus="0x01"');
    expect(kept.addresses['pci:0000:01:00.0']).toContain('multifunction="on"');
    expect(kept.addresses['pci:0000:01:00.1']).toContain('function="0x1"');
    expect(kept.addresses.video).toContain('slot="0x01"');
    expect(kept.addresses['usb:xhci-qemu']).toContain('bus="0x02"');
    expect(kept.addresses['fs:data']).toContain('bus="0x04"');
  });
  it('starts afresh what changes kind: another machine, firmware or CPU mode', () => {
    const other = keptFrom(OTHER, old, { ...same, machine: 'i440fx', firmware: 'bios', cpuMode: 'emulated', clock: 'utc', hyperv: false, multifunction: [] });
    expect(other.machineType).toBeNull();
    expect(other.os).toBeNull();
    expect(other.controllers).toBe('');
    expect(other.addresses).toEqual({});
    expect(other.cpu).toBe('');
    expect(other.clock).toBeNull();
    expect(other.hyperv).toBeNull();
    expect(other.features).not.toContain('smm');
    expect(other.devices).not.toContain('<tpm');
  });
  it('lets a card that is no longer one card of several functions find a new place', () => {
    const single = keptFrom(OTHER, old, { ...same, multifunction: [] });
    expect(single.addresses['pci:0000:01:00.0']).toBeUndefined();
    expect(single.addresses['pci:0000:03:00.0']).toContain('bus="0x06"');
  });
  it('writes a definition that reads back as the same VM', () => {
    const spec: DomainSpec = {
      ...BASE,
      name: 'win',
      uuid: '93ed2888-ec39-4c1d-9187-e2bd269f7673',
      description: old.description,
      windows: true,
      vcpus: 4,
      pinnedCpus: old.pinnedCpus,
      topology: old.topology,
      migratable: false,
      memoryMb: 4096,
      maxMemoryMb: 8192,
      firmware: 'uefi-tpm',
      usbController: 'xhci-qemu',
      boot: { hd: 2, cdrom: 1, network: null },
      hyperv: true,
      clock: 'localtime',
      balloon: false,
      disks: [
        { path: '/mnt/user/domains/win/vdisk1.img', kind: 'file', format: 'raw', bus: 'sata', cache: 'writeback', target: 'hdc' },
        { path: '/dev/disk/by-id/ata-Samsung_SSD_870_S5', kind: 'device', format: 'raw', bus: 'virtio', cache: 'none', target: 'vdb' },
      ],
      cdroms: [{ path: '/mnt/user/isos/Win11.iso', target: 'sda' }, { path: '/mnt/user/isos/virtio-win.iso', target: 'sdb' }],
      shares: old.shares,
      pci: ['0000:01:00.0', '0000:01:00.1', '0000:03:00.0'],
      multifunction: ['0000:01:00.0', '0000:01:00.1'],
      roms: { '0000:01:00.0': '/mnt/user/vbios/gtx.rom' },
      sound: 'ich9',
      video: 'qxl',
      displays: 2,
      videoMemoryMb: 32,
      console: { protocol: 'vnc', port: 5901, password: 'secret', keymap: 'de', copyPaste: false },
      nics: [{ kind: 'bridge', source: 'br0', model: 'virtio-net', mac: '52:54:00:aa:bb:cc' }],
      usb: [{ id: '046d:c52b', optional: true, bootOrder: 1 }],
      inputs: old.inputs,
      kept,
    };
    const xml = domainXml(spec);
    // The disk known to the form as hdc stays hdc (snapshots know it by that name), even on SATA.
    expect(xml).toContain('<target dev="hdc" bus="sata"/>');
    expect(xml).toContain('<rom file="/mnt/user/vbios/gtx.rom"/><address type="pci" domain="0x0000" bus="0x07" slot="0x00" function="0x0" multifunction="on"/>');
    expect(xml).not.toContain('index="15"');
    expect(xml).toContain('<controller type="usb" index="0" model="qemu-xhci" ports="15"><address type="pci" domain="0x0000" bus="0x02" slot="0x00" function="0x0"/></controller>');
    expect(xml).toContain('<loader readonly="yes" secure="yes" type="pflash">');
    expect(xml).toContain('machine="pc-q35-10.2"');
    expect(xml).not.toContain('<console type="pty"/>');
    expect(xml.match(/<tpm/g)).toHaveLength(1);
    expect(xml.match(/<smm/g)).toHaveLength(1);
    expect(xml).toContain('<cputune><vcpupin vcpu="0" cpuset="2"/><vcpupin vcpu="1" cpuset="6"/><vcpupin vcpu="2" cpuset="3"/><vcpupin vcpu="3" cpuset="7"/><emulatorpin cpuset="0"/></cputune>');
    const again = parseConfig(xml, HOST, EXTRA);
    expect({ ...again, bootOrder: undefined }).toEqual({ ...old, bootOrder: undefined });
    // USB devices with a place of their own number every device; the others keep their order behind them.
    expect(again.bootOrder).toEqual({ cdrom: 1, hd: 2 });
  });
});

describe('new devices in a definition', () => {
  it('gives one of two USB devices of the same model by its port, and reads it back', () => {
    const xml = domainXml({
      ...BASE,
      usb: [
        { id: '0627:0001@1-2.3', optional: false, bootOrder: null, at: { bus: 1, device: 3, port: '1-2.3' } },
        { id: '0627:0001@1.4', optional: false, bootOrder: null, at: { bus: 1, device: 4, port: null } },
        { id: '13fe:6700', optional: false, bootOrder: null },
      ],
    });
    expect(xml).toContain('<source><vendor id="0x0627"/><product id="0x0001"/><address bus="1" device="3"/></source><alias name="ua-usbport-1-2_3"/></hostdev>');
    expect(xml).toContain('<source><vendor id="0x0627"/><product id="0x0001"/><address bus="1" device="4"/></source></hostdev>');
    expect(xml).toContain('<source><vendor id="0x13fe"/><product id="0x6700"/></source></hostdev>');
    expect(parseConfig(xml, HOST, EXTRA).usbDevices.map((u) => u.id)).toEqual(['0627:0001@1-2.3', '0627:0001@1.4', '13fe:6700']);
  });
  it('keeps the mark that the agent starts the VM with the server, and a clone drops it', () => {
    const mark = '<servix-autostart:autostart xmlns:servix-autostart="https://techshan.app/xmlns/autostart/1.0"/>';
    const marked = OTHER.replace('</metadata>', `${mark}</metadata>`);
    expect(marked).not.toBe(OTHER);
    const was = parseConfig(marked, HOST, EXTRA);
    const kept = keptFrom(marked, was, { machine: was.machine, firmware: was.firmware, cpuMode: was.cpuMode, clock: was.clock, hyperv: was.hyperv, shares: was.shares, multifunction: [] });
    expect(startsByAgent(domainXml({ ...BASE, kept }))).toBe(true);
    expect(withoutAgentStart(marked).replace(/\s+/g, '')).toBe(OTHER.replace(/\s+/g, ''));
    expect(startsByAgent(withoutAgentStart(marked))).toBe(false);
  });
  it('keeps the number of ports the USB controller has', () => {
    const made = OTHER.replace(/<controller type="usb"[^>]*model="qemu-xhci"[^>]*>/, (c) => c.replace(/ ports="\d+"/, ''));
    expect(made).not.toBe(OTHER);
    const was = parseConfig(made, HOST, EXTRA);
    const kept = keptFrom(made, was, { machine: was.machine, firmware: was.firmware, cpuMode: was.cpuMode, clock: was.clock, hyperv: was.hyperv, shares: was.shares, multifunction: [] });
    expect(domainXml({ ...BASE, usbController: 'xhci-qemu', kept })).toMatch(/<controller type="usb" index="0" model="qemu-xhci">/);
    expect(domainXml({ ...BASE, usbController: 'xhci-qemu' })).toContain('model="qemu-xhci" ports="15"');
  });
  it('names drives per bus and adds what SCSI needs', () => {
    const xml = domainXml({
      ...BASE,
      disks: [
        BASE.disks[0]!,
        { path: '/pool/b.qcow2', kind: 'file', format: 'qcow2', bus: 'virtio', cache: 'none' },
        { path: '/pool/c.qcow2', kind: 'file', format: 'qcow2', bus: 'scsi', cache: 'default' },
        { path: '/dev/disk/by-id/nvme-X', kind: 'device', format: 'raw', bus: 'sata', cache: 'default' },
      ],
      cdroms: [{ path: '/pool/a.iso' }, { path: '/pool/virtio-win.iso' }],
    });
    expect(xml).toContain('<source file="/pool/b.qcow2"/><target dev="vdb" bus="virtio"/>');
    expect(xml).toContain('discard="unmap" cache="none"/>');
    expect(xml).toContain('<target dev="sda" bus="scsi"/>');
    expect(xml).toContain('<disk type="block" device="disk"><driver name="qemu" type="raw" discard="unmap"/><source dev="/dev/disk/by-id/nvme-X"/><target dev="sdb" bus="sata"/>');
    expect(xml).toContain('<source file="/pool/a.iso"/><target dev="sdc" bus="sata"/><readonly/></disk>');
    expect(xml).toContain('<source file="/pool/virtio-win.iso"/><target dev="sdd" bus="sata"/><readonly/></disk>');
    expect(xml).toContain('<controller type="scsi" index="0" model="virtio-scsi"/>');
  });
  it('writes a CPU topology, sound, keyboards, more network cards and no balloon', () => {
    const xml = domainXml({
      ...BASE,
      topology: { sockets: 1, cores: 2, threads: 2 },
      sound: 'ich9',
      inputs: ['/dev/input/by-id/usb-K-event-kbd', '/dev/input/by-id/usb-M-event-mouse'],
      balloon: false,
      nics: [...BASE.nics, { kind: 'bridge', source: 'br0', model: 'e1000e', mac: null }],
      boot: { hd: 1, cdrom: null, network: 2 },
      usb: [{ id: '13fe:6700', optional: false, bootOrder: 1 }],
    });
    expect(xml).toContain('<cpu mode="host-passthrough"><topology sockets="1" dies="1" cores="2" threads="2"/></cpu>');
    expect(xml).toContain('<sound model="ich9"/>');
    expect(xml).toContain('<input type="evdev"><source dev="/dev/input/by-id/usb-K-event-kbd" grab="all" repeat="on" grabToggle="ctrl-ctrl"/></input>');
    expect(xml).toContain('<input type="evdev"><source dev="/dev/input/by-id/usb-M-event-mouse"/></input>');
    expect(xml).toContain('<memballoon model="none"/>');
    expect(xml).toContain('<source network="default"/><model type="virtio"/><boot order="3"/></interface>');
    expect(xml).toContain('<source bridge="br0"/><model type="e1000e"/></interface>');
  });
  it('starts a graphics card with its own firmware file', () => {
    const xml = domainXml({ ...BASE, pci: ['0000:01:00.0'], roms: { '0000:01:00.0': '/mnt/user/vbios/a&b.rom' } });
    expect(xml).toContain('</source><rom file="/mnt/user/vbios/a&amp;b.rom"/></hostdev>');
  });
});
