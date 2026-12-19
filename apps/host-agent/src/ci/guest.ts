// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, lstat, mkdir, readFile, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { promisify } from 'node:util';
import { guestInit } from './guest-init.js';
import { runnerDownload } from './github.js';

const run = promisify(execFile);
const root = '/var/lib/servix-ci';
const work = root + '/native';
const base = root + '/base.qcow2';
const unit = 'servix-github.service';
const old = 'servix-ci-broker.service';
const image = 'noble-server-cloudimg-amd64.img';
const tools = ['qemu-system-x86_64', 'qemu-img', 'systemd-run', 'curl', 'gpgv'];

export function supported() {
  return process.arch === 'x64' && process.getuid?.() === 0 && ['/dev/kvm', '/run/systemd/system', '/sys/fs/cgroup/cgroup.controllers',
    ...(hasImage() ? [] : ['/usr/share/keyrings/ubuntu-cloudimage-keyring.gpg', '/usr/bin/cloud-localds']), ...tools.map(t => '/usr/bin/' + t)].every(p => existsSync(p));
}

export async function enoughDisk() {
  const fs = await statfs(existsSync(root) ? root : '/var/lib');
  return fs.bavail * fs.bsize >= 63 * 2 ** 30;
}

async function systemctl(...args: string[]) {
  return (await run('/usr/bin/systemctl', args, { timeout: 15000 })).stdout.trim();
}

export async function active(service = unit) {
  const state = await systemctl('show', '--property=ActiveState', '--value', service);
  return !['inactive', 'failed'].includes(state);
}

export async function legacy() {
  if (!existsSync('/run/systemd/system')) return false;
  return existsSync('/etc/systemd/system/multi-user.target.wants/' + old) || await active(old);
}

export async function legacyBusy() {
  return await active('servix-ci@build.service') || existsSync(root + '/current.json') || existsSync('/run/servix-ci-request') ||
    await active('servix-ci-supervisor.service') || await active('servix-ci@job.service');
}

// Stop the old poller only during an explicit handover. Never stop one of its guests.
export async function handover() {
  if (await legacyBusy()) throw new Error('Busy');
  try {
    await systemctl('disable', '--now', old);
    if (await legacyBusy() || await legacy()) throw new Error('Busy');
  } catch (error) {
    await restore();
    throw error;
  }
}
export const restore = () => systemctl('enable', '--now', old);
export const control = (action: 'freeze' | 'thaw' | 'stop') => systemctl(action, unit);

export function guestArgs(cores: number, building: boolean, check: boolean) {
  const local = Object.values(networkInterfaces()).flatMap(rows => rows?.filter(r => r.family === 'IPv4').map(r => r.address) ?? []);
  const properties = [
    'User=servix-ci', 'SupplementaryGroups=kvm', 'Slice=servix-compute.slice', 'BindsTo=servix-agent.service', 'After=servix-agent.service',
    'CPUQuota=' + cores * 100 + '%', 'CPUQuotaPeriodSec=10ms', 'CPUWeight=10', 'IOWeight=10',
    'MemoryHigh=7680M', 'MemoryMax=8G', 'MemorySwapMax=0', 'TasksMax=' + (28 + cores), 'LimitCORE=0',
    'RuntimeMaxSec=' + (building ? '45min' : check ? '3min' : '3h'), 'TimeoutStopSec=10s',
    'NoNewPrivileges=true', 'PrivateTmp=true', 'ProtectHome=true', 'ProtectSystem=strict', 'ReadWritePaths=' + work + '/disk',
    'ProtectKernelTunables=true', 'ProtectKernelModules=true', 'ProtectControlGroups=true', 'CapabilityBoundingSet=',
    'RestrictAddressFamilies=AF_UNIX AF_INET AF_NETLINK', 'DevicePolicy=closed', 'DeviceAllow=/dev/kvm rw',
    'IPAddressDeny=0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16 198.18.0.0/15 224.0.0.0/3 ::/0 ' + local.join(' '),
    'StandardOutput=' + (building || check ? 'file:' + work + '/serial' : 'null'), 'StandardError=null',
  ];
  return ['--unit=' + unit, '--collect', '--service-type=exec', ...properties.map(p => '--property=' + p),
    '/usr/bin/qemu-system-x86_64', '-object', 'main-loop,id=main-loop,thread-pool-max=6', '-enable-kvm',
    '-cpu', 'host', '-smp', String(cores), '-m', '7168', '-nodefaults', '-display', 'none', '-serial', 'stdio', '-no-reboot',
    '-sandbox', 'on,obsolete=deny,elevateprivileges=deny,spawn=deny,resourcecontrol=deny',
    '-drive', 'file=' + work + '/disk,format=qcow2,if=virtio,discard=unmap,cache=none',
    '-drive', 'file=' + work + '/input,format=raw,if=virtio,readonly=on',
    '-netdev', 'user,id=net,ipv6=off', '-device', 'virtio-net-pci,netdev=net', '-device', 'virtio-rng-pci'];
}

export async function clean() {
  if (await active()) throw new Error('Still running');
  if (existsSync(root)) await trusted(root);
  await rm(work, { recursive: true, force: true });
}

export function hasImage() { return existsSync(base); }

async function trusted(file: string) {
  const stat = await lstat(file);
  if (stat.uid !== 0 || stat.isSymbolicLink() || (stat.mode & 0o022)) throw new Error('Unsafe image path');
}

async function build(repo: string, signal: AbortSignal) {
  const opts = { cwd: work, signal, timeout: 600000 };
  for (const file of ['SHA256SUMS', 'SHA256SUMS.gpg', image]) {
    await run('/usr/bin/curl', ['--retry', '2', '-fsS', '-o', file, 'https://cloud-images.ubuntu.com/noble/current/' + file], opts);
  }
  await run('/usr/bin/gpgv', ['--keyring', '/usr/share/keyrings/ubuntu-cloudimage-keyring.gpg', 'SHA256SUMS.gpg', 'SHA256SUMS'], opts);
  const digest = (await readFile(work + '/SHA256SUMS', 'utf8')).split('\n').find(l => l.slice(66) === image)?.slice(0, 64);
  const { stdout } = await run('/usr/bin/sha256sum', [image], opts);
  if (!digest || digest !== stdout.slice(0, 64)) throw new Error('Invalid Ubuntu image');
  // Flatten the disk, so replacing the downloaded cloud image never breaks an older base.
  await run('/usr/bin/qemu-img', ['convert', '-O', 'qcow2', image, 'disk'], opts);
  await run('/usr/bin/qemu-img', ['resize', 'disk', '48G'], opts);
  const file = await runnerDownload(repo);
  await writeFile(work + '/seed', guestInit.replace('RUNNER_URL', file.download_url).replace('RUNNER_DIGEST', file.sha256_checksum));
  await run('/usr/bin/cloud-localds', ['input', 'seed'], opts);
}

export async function boot(cores: number, repo: string, mode: 'build' | 'check' | 'jit' | 'privileged', config: string, signal: AbortSignal) {
  const slice = '/sys/fs/cgroup/servix.slice/servix-compute.slice/';
  const [cpu, memory] = await Promise.all(['cpu.max', 'memory.max'].map(f => readFile(slice + f, 'utf8')));
  if (!cpu || !memory || memory.trim() === 'max' || !await enoughDisk()) throw new Error('Compute limits unavailable');
  await mkdir(root, { recursive: true });
  await trusted(root);
  await clean();
  await mkdir(work, { mode: 0o750 });
  if (!(await readFile('/etc/passwd', 'utf8')).includes('\nservix-ci:')) {
    await run('/usr/sbin/useradd', ['--system', '--user-group', '--no-create-home', '--shell', '/usr/sbin/nologin', 'servix-ci']);
  }
  await run('/usr/bin/chgrp', ['servix-ci', work]);
  await chmod(work, 0o750);
  if (mode === 'build') await build(repo, signal);
  else {
    await trusted(base);
    await run('/usr/bin/qemu-img', ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', base, work + '/disk']);
    const input = Buffer.alloc(131072);
    if (config.length > 131000 || (mode !== 'check' && !/^[a-zA-Z0-9+/=]+$/.test(config))) throw new Error('Invalid runner configuration');
    input.write(mode + '\n' + config + '\n');
    await writeFile(work + '/input', input, { mode: 0o600, flag: 'wx' });
    input.fill(0);
  }
  await run('/usr/bin/chown', ['servix-ci:servix-ci', work + '/input', work + '/disk']);
  await chmod(work + '/input', 0o400);
  signal.throwIfAborted();
  await run('/usr/bin/systemd-run', guestArgs(cores, mode === 'build', mode === 'check'), { timeout: 20000 });
}

export async function verify(building: boolean) {
  const serial = await readFile(work + '/serial', 'utf8');
  if (!serial.includes(building ? 'BUILD-SUCCESS' : 'CHECK-PASS')) throw new Error('Guest setup failed');
  if (building) {
    await run('/usr/bin/chown', ['root:servix-ci', work + '/disk']);
    await chmod(work + '/disk', 0o640);
    await rename(work + '/disk', base);
  }
}
