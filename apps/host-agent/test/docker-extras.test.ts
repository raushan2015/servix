// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { device, extrasFor, extrasOf, webUiOf } from '../src/docker/container-extras.js';
import { describeDevices } from '../src/docker/create-options.js';

describe('a container’s devices', () => {
  it('reads a device line in each of its three forms', () => {
    expect(device('/dev/ttyUSB0')).toEqual({ PathOnHost: '/dev/ttyUSB0', PathInContainer: '/dev/ttyUSB0', CgroupPermissions: 'rwm' });
    expect(device('/dev/ttyUSB0:/dev/ttyZigbee')).toEqual({ PathOnHost: '/dev/ttyUSB0', PathInContainer: '/dev/ttyZigbee', CgroupPermissions: 'rwm' });
    expect(device('/dev/sdb:/dev/sdb:r').CgroupPermissions).toBe('r');
    expect(device('/dev/serial/by-id/usb-Silicon_Labs_CP2102-if00-port0').PathOnHost).toBe('/dev/serial/by-id/usb-Silicon_Labs_CP2102-if00-port0');
  });
  it('refuses what is not a device of the server', () => {
    for (const bad of ['/etc/passwd', 'ttyUSB0', '/dev/../etc/shadow', '/dev/a b', '/dev/x:/y:rwx']) expect(() => device(bad), bad).toThrow();
  });
  it('names the devices it offers', () => {
    expect(describeDevices(['/dev/video0', '/dev/ttyUSB0', '/dev/serial/by-id/usb-ITead_Sonoff_Zigbee-if00']).map((d) => d.label)).toEqual(['ITead Sonoff Zigbee-if00', 'USB serial adapter', 'Camera / video capture']);
  });
});

describe('a container’s extra settings', () => {
  it('gives the server’s own graphics as /dev/dri and the groups that own it', () => {
    const { host } = extrasFor({ gpu: 'dri' }, [44, 993, 44]);
    expect(host.Devices).toEqual([{ PathOnHost: '/dev/dri', PathInContainer: '/dev/dri', CgroupPermissions: 'rwm' }]);
    expect(host.GroupAdd).toEqual(['44', '993']);
  });
  it('asks NVIDIA’s runtime for all cards, or the ones named', () => {
    expect(extrasFor({ gpu: 'nvidia' }).host.DeviceRequests).toEqual([{ Driver: 'nvidia', Count: -1, Capabilities: [['gpu']] }]);
    expect(extrasFor({ gpu: 'nvidia', nvidiaIds: ['0', 'GPU-8a2f1c3e-aaaa'] }).host.DeviceRequests).toEqual([{ Driver: 'nvidia', DeviceIDs: ['0', 'GPU-8a2f1c3e-aaaa'], Capabilities: [['gpu']] }]);
    expect(() => extrasFor({ gpu: 'nvidia', nvidiaIds: ['all; rm'] })).toThrow();
  });
  it('writes privileges, shared memory, hosts, identity and labels', () => {
    const r = extrasFor({ privileged: true, capAdd: ['net_admin', 'CAP_SYS_PTRACE'], shmMb: 256, extraHosts: ['db:192.168.1.10', 'host.docker.internal:host-gateway'], hostname: 'media', user: '1000:1000', workdir: '/app', labels: ['traefik.enable=true', 'plain'] });
    expect(r.host).toEqual({ Privileged: true, CapAdd: ['NET_ADMIN', 'SYS_PTRACE'], ShmSize: 256 * 1024 * 1024, ExtraHosts: ['db:192.168.1.10', 'host.docker.internal:host-gateway'] });
    expect(r.config).toEqual({ Hostname: 'media', User: '1000:1000', WorkingDir: '/app' });
    expect(r.labels).toEqual({ 'traefik.enable': 'true', plain: '' });
  });
  it('adds nothing when nothing is asked for', () => {
    expect(extrasFor({})).toEqual({ config: {}, host: {}, labels: {} });
  });
  it('refuses a capability, a host or a user that is not one', () => {
    expect(() => extrasFor({ capAdd: ['EVERYTHING'] })).toThrow();
    expect(() => extrasFor({ extraHosts: ['db'] })).toThrow();
    expect(() => extrasFor({ user: 'a b' })).toThrow();
  });
  it('reads the same settings back from a container', () => {
    const x = { gpu: 'dri' as const, devices: ['/dev/ttyUSB0:/dev/ttyZigbee', '/dev/sdb:/dev/sdb:r'], privileged: true, capAdd: ['NET_ADMIN'], shmMb: 256, extraHosts: ['db:192.168.1.10'], hostname: 'media', user: '1000:1000' };
    const made = extrasFor(x, [44]);
    expect(extrasOf({ Config: made.config, HostConfig: made.host })).toEqual(x);
    expect(extrasOf({ Config: { Hostname: '0123456789ab' }, HostConfig: { ShmSize: 64 * 1024 * 1024 } })).toEqual({});
  });
});

describe('a container’s web page', () => {
  it('keeps the address in a label of its own and reads it back apart from the other labels', () => {
    const made = extrasFor({ webUi: 'http://[IP]:[PORT:8080]/admin', labels: ['traefik.enable=true'] });
    expect(made.labels).toEqual({ 'traefik.enable': 'true', 'servix.webui': 'http://[IP]:[PORT:8080]/admin' });
    expect(extrasOf({ Config: { Labels: made.labels } }, () => true)).toEqual({ labels: ['traefik.enable=true'], webUi: 'http://[IP]:[PORT:8080]/admin' });
  });
  it('reads the address Unraid keeps, and refuses one that is not a web address', () => {
    expect(webUiOf({ 'net.unraid.docker.webui': 'http://[IP]:[PORT:32400]/web' })).toBe('http://[IP]:[PORT:32400]/web');
    expect(webUiOf({})).toBeNull();
    for (const bad of ['javascript:alert(1)', 'ftp://[IP]', 'http://a b']) expect(() => extrasFor({ webUi: bad }), bad).toThrow();
  });
});
