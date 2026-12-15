// Author: RAUSHAN KUMAR CHAUDHARY
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describeCron, nextCronWall, parseCron } from '@servix/validation';
import { describe, expect, it } from 'vitest';
import { compilerOf, featuresOf } from '../src/settings/boot/info.js';
import { parseEfibootmgr } from '../src/settings/boot/efi.js';
import { grubVars, setGrubVar } from '../src/settings/boot/grub-env.js';
import { parseGrubMenu, resolveGrubDefault } from '../src/settings/boot/grub-menu.js';
import { inferLevel, parseDmesg, parseLine } from '../src/settings/logs/parse.js';
import { decodeAddr } from '../src/settings/processes/detail.js';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');

describe('boot & kernel parsers', () => {
  it('walks grub.cfg submenus into GRUB_DEFAULT-style ids, titles and positions', () => {
    const entries = parseGrubMenu(fixture('grub-ubuntu.cfg'));
    expect(entries.map((e) => e.indexes)).toEqual(['0', '1>0', '1>1', '1>2', '2']);
    expect(entries[3]).toMatchObject({ id: 'gnulinux-advanced-1c2d>gnulinux-6.8.0-29-generic-advanced-1c2d', kernel: '6.8.0-29-generic', options: 'quiet splash $vt_handoff' });
    expect(resolveGrubDefault(entries, '0')?.kernel).toBe('6.8.0-31-generic');
    expect(resolveGrubDefault(entries, '1>2')?.kernel).toBe('6.8.0-29-generic');
    expect(resolveGrubDefault(entries, 'Advanced options for Ubuntu>Ubuntu, with Linux 6.8.0-29-generic')?.indexes).toBe('1>2');
    expect(resolveGrubDefault(entries, 'gnulinux-6.8.0-29-generic-advanced-1c2d')?.indexes).toBe('1>2');
  });

  it('reads and rewrites /etc/default/grub keys without touching the rest', () => {
    const text = fixture('default-grub');
    expect(grubVars(text)).toMatchObject({ GRUB_DEFAULT: '0', GRUB_TIMEOUT: '5', GRUB_CMDLINE_LINUX_DEFAULT: 'quiet splash' });
    const next = setGrubVar(setGrubVar(text, 'GRUB_TIMEOUT', '10'), 'GRUB_DEFAULT', 'a>b');
    expect(next).toContain('GRUB_TIMEOUT=10\n');
    expect(next).toContain('GRUB_DEFAULT="a>b"\n');
    expect(next).toContain('#GRUB_HIDDEN_TIMEOUT=0');
    expect(setGrubVar('X=1\n', 'GRUB_SAVEDEFAULT', 'true')).toBe('X=1\nGRUB_SAVEDEFAULT="true"\n');
    expect(grubVars(setGrubVar('', 'K', 'a "b" $c'))).toEqual({ K: 'a "b" $c' });
  });

  it('parses efibootmgr', () => {
    const o = parseEfibootmgr(
      'BootCurrent: 0001\nTimeout: 1 seconds\nBootOrder: 0001,0000,0003\nBoot0000* Windows Boot Manager\tHD(1,GPT,..)/File(\\EFI\\Microsoft\\Boot\\bootmgfw.efi)\nBoot0001* ubuntu\tHD(1,GPT,..)/File(\\EFI\\ubuntu\\shimx64.efi)\nBoot0002  UEFI: USB Drive\tPciRoot(0x0)/Pci(0x14,0x0)/USB(0,0)\nBoot0003* Network Boot (PXE)\tPciRoot(0x0)/MAC(001122334455,0)/IPv4(0.0.0.0)\n',
    );
    expect(o.current).toBe('0001');
    expect(o.entries.map((e) => [e.num, e.active, e.type])).toEqual([
      ['0001', true, 'UEFI'],
      ['0000', true, 'UEFI'],
      ['0003', true, 'Network'],
      ['0002', false, 'USB'],
    ]);
  });

  it('reads the compiler and features from the kernel version strings', () => {
    expect(compilerOf('Linux version 6.8.0-31-generic (buildd@lcy02-amd64-080) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.2.0-23ubuntu4) 13.2.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #31-Ubuntu SMP')).toBe('gcc (Ubuntu 13.2.0)');
    expect(featuresOf('#31-Ubuntu SMP PREEMPT_DYNAMIC Sat Apr 20 00:40:06 UTC 2024', 'x86_64', true)).toEqual(['PREEMPT', 'SMP', '64-bit', 'UEFI']);
  });
});

describe('process sockets', () => {
  it('decodes /proc/net addresses', () => {
    expect(decodeAddr('0100007F:1F90')).toBe('127.0.0.1:8080');
    expect(decodeAddr('00000000000000000000000001000000:0016')).toBe('[::1]:22');
    expect(decodeAddr('0000000000000000FFFF00000100A8C0:01BB')).toBe('192.168.0.1:443');
  });
});

describe('log lines', () => {
  it('parses syslog lines in the host time zone and infers levels', () => {
    const e = parseLine('Sep 22 10:24:31 unraid dockerd[432]: level=error msg="Failed to start"', 'x', 'syslog', '/var/log/syslog', 'Asia/Tokyo');
    expect(e).toMatchObject({ host: 'unraid', service: 'dockerd', pid: 432, level: 'error' });
    expect(e.at?.slice(11, 19)).toBe('01:24:31');
    const iso = parseLine('2026-09-22T10:24:31.123+09:00 host sshd[723]: Accepted publickey for servix', 'y', 'auth', null);
    expect(iso).toMatchObject({ service: 'sshd', level: 'info', at: '2026-09-22T01:24:31.123Z' });
    // BusyBox syslogd (Alpine): facility.level sits between host and program.
    expect(parseLine('Oct  5 05:40:59 alpine daemon.warn crond[13716]: WARNING: crond has already been started', 'b', 'messages', '/var/log/messages', 'UTC')).toMatchObject({ host: 'alpine', service: 'crond', pid: 13716, level: 'warning', message: 'WARNING: crond has already been started' });
    expect(parseLine('2026-09-26 07:14:10 configure ca-certificates-java:all 20240118 <none>', 'd', 'dpkg', '/var/log/dpkg.log', 'UTC')).toMatchObject({ service: 'dpkg', host: null, message: 'configure ca-certificates-java:all 20240118 <none>' });
    expect(inferLevel('app[2187]: WARN High memory usage detected: 82%')).toBe('warning');
    expect(inferLevel('Out of memory: Killed process 2541 (python3)')).toBe('critical');
    expect(parseDmesg('kern  :err   : 2026-09-22T10:24:31,123456+09:00 EXT4-fs error', 'z')).toMatchObject({ level: 'error', service: 'kernel' });
  });
});

describe('cron', () => {
  it('computes the next run and a readable summary', () => {
    const from = { year: 2026, month: 9, day: 22, hour: 10, minute: 24 };
    expect(nextCronWall(parseCron('0 2 * * *'), from)).toEqual({ year: 2026, month: 9, day: 23, hour: 2, minute: 0 });
    expect(nextCronWall(parseCron('*/15 * * * *'), from)).toMatchObject({ hour: 10, minute: 30 });
    expect(nextCronWall(parseCron('0 3 * * 0'), from)).toMatchObject({ day: 27, hour: 3 });
    // Day-of-month OR weekday when both are set (Vixie cron).
    expect(nextCronWall(parseCron('0 0 1 * 3'), from)).toMatchObject({ day: 23 });
    expect(nextCronWall(parseCron('0 0 30 2 *'), from)).toBeNull();
    expect(nextCronWall(parseCron('@reboot'), from)).toBeNull();
    expect(describeCron('0 2 * * *')).toBe('At 02:00 every day');
    expect(describeCron('*/15 * * * *')).toBe('Every 15 minutes');
    expect(() => parseCron('61 * * * *')).toThrow(/minute/);
    expect(() => parseCron('* * *')).toThrow(/5 fields/);
  });
});
