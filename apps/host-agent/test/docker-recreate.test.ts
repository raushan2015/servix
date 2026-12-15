// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { MASK, ownConfig, recreatePlan, settingsOf, type Inspect, type RecreateInput } from '../src/docker/recreate.js';

const ID = 'abcdef012345' + '0'.repeat(52);
const HOST = { Name: 'server', NCPU: 8, MemTotal: 16 * 1024 ** 3 };
const IMAGE = { Env: ['PATH=/usr/bin', 'NGINX_VERSION=1.27'], Cmd: ['nginx', '-g', 'daemon off;'], Entrypoint: ['/docker-entrypoint.sh'], WorkingDir: '', Labels: { maintainer: 'NGINX' }, ExposedPorts: { '80/tcp': {} }, Volumes: { '/var/cache/nginx': {} }, StopSignal: 'SIGQUIT' };
const ANON = 'f'.repeat(64);

function container(over: { Config?: Record<string, unknown>; HostConfig?: Record<string, unknown> } & Partial<Omit<Inspect, 'Config' | 'HostConfig'>> = {}): Inspect {
  const { Config, HostConfig, ...rest } = over;
  return {
    Id: ID,
    Name: '/web',
    Image: 'sha256:1111',
    State: { Running: true },
    Config: { Hostname: 'abcdef012345', Image: 'nginx:1.27', Env: ['TZ=Asia/Tokyo', 'TOKEN=secret', ...IMAGE.Env], Cmd: IMAGE.Cmd, Entrypoint: IMAGE.Entrypoint, WorkingDir: '', Labels: { maintainer: 'NGINX', 'traefik.enable': 'true', 'ai.techshan.created-by': 'techshan-ai-office' }, ExposedPorts: { '80/tcp': {} }, Volumes: { '/var/cache/nginx': {} }, StopSignal: 'SIGQUIT', Tty: false, ...Config },
    HostConfig: { NetworkMode: 'bridge', Binds: ['site:/usr/share/nginx/html:ro'], PortBindings: { '80/tcp': [{ HostIp: '', HostPort: '8080' }], '53/udp': [{ HostIp: '127.0.0.1', HostPort: '5353' }] }, RestartPolicy: { Name: 'unless-stopped' }, Memory: 0, NanoCpus: 0, ShmSize: 64 * 1024 ** 2, LogConfig: { Type: 'json-file' }, ...HostConfig },
    Mounts: [
      { Type: 'volume', Name: 'site', Source: '/var/lib/docker/volumes/site/_data', Destination: '/usr/share/nginx/html' },
      { Type: 'volume', Name: ANON, Source: `/var/lib/docker/volumes/${ANON}/_data`, Destination: '/var/cache/nginx' },
    ],
    NetworkSettings: { Networks: { bridge: { IPAMConfig: null, Aliases: null } } },
    ...rest,
  };
}

/** What the form sends when nothing in it was touched. */
const untouched = (i: Inspect, image = IMAGE): RecreateInput => {
  const { stack: _stack, selfRemoving: _rm, ...s } = settingsOf(i, image, HOST.Name);
  return { ...s, name: i.Name.slice(1), restart: i.HostConfig.RestartPolicy.Name, memoryMb: 0, cpus: 0 };
};

describe('a container’s settings read back', () => {
  it('leaves out what the image gives by itself', () => {
    expect(ownConfig(container(), IMAGE)).toEqual({ Image: 'nginx:1.27', Tty: false, Env: ['TZ=Asia/Tokyo', 'TOKEN=secret'], Labels: { 'traefik.enable': 'true', 'ai.techshan.created-by': 'techshan-ai-office' } });
  });
  it('keeps the command of a container that has an entry point of its own, even when it reads as the image’s', () => {
    expect(ownConfig(container({ Config: { Entrypoint: ['/init'] } }), IMAGE)).toMatchObject({ Entrypoint: ['/init'], Cmd: IMAGE.Cmd });
  });
  it('shows them as Create Container takes them, values of the environment masked', () => {
    expect(settingsOf(container(), IMAGE)).toEqual({
      image: 'nginx:1.27',
      ports: ['8080:80', '127.0.0.1:5353:53/udp'],
      volumes: ['site:/usr/share/nginx/html:ro', `${ANON}:/var/cache/nginx`],
      env: [`TZ=${MASK}`, `TOKEN=${MASK}`],
      command: '',
      network: '',
      labels: ['traefik.enable=true'],
      stack: null,
      selfRemoving: false,
    });
  });
  it('reads a command typed in Create Container, a network, a working folder and a stack', () => {
    const s = settingsOf(container({ Config: { Cmd: ['sh', '-c', 'nginx -t && nginx'], WorkingDir: '/srv', Hostname: 'web', Labels: { 'com.docker.compose.project': 'shop' } }, HostConfig: { NetworkMode: 'apps', AutoRemove: true } }), IMAGE);
    expect(s).toMatchObject({ command: 'nginx -t && nginx', network: 'apps', workdir: '/srv', hostname: 'web', stack: 'shop', selfRemoving: true });
  });
  it('does not take the server’s name for the container’s on the server’s own network', () => {
    expect(settingsOf(container({ Config: { Hostname: 'server' }, HostConfig: { NetworkMode: 'host' } }), IMAGE, 'server').hostname).toBeUndefined();
  });
});

describe('a container made again', () => {
  it('is the same container when nothing was changed, with Docker’s own volume carried over by name', () => {
    const i = container();
    const { name, body, networks } = recreatePlan(i, IMAGE, untouched(i), HOST);
    expect(name).toBe('web');
    expect(networks).toEqual([]);
    expect(body).toEqual({ ...ownConfig(i, IMAGE), HostConfig: { ...i.HostConfig, Binds: ['site:/usr/share/nginx/html:ro', `${ANON}:/var/cache/nginx`] } });
  });
  it('takes new ports, volumes and image, and keeps the rest', () => {
    const i = container();
    const { body } = recreatePlan(i, IMAGE, { ...untouched(i), image: 'nginx:1.28', ports: ['9090:80'], volumes: ['/srv/site:/usr/share/nginx/html'] }, HOST);
    expect(body.Image).toBe('nginx:1.28');
    expect(body.ExposedPorts).toEqual({ '80/tcp': {} });
    expect(body.HostConfig.PortBindings).toEqual({ '80/tcp': [{ HostPort: '9090' }] });
    expect(body.HostConfig.Binds).toEqual(['/srv/site:/usr/share/nginx/html']);
    expect(body.HostConfig.LogConfig).toEqual({ Type: 'json-file' });
    expect(body.Env).toEqual(['TZ=Asia/Tokyo', 'TOKEN=secret']);
  });
  it('keeps the value of a variable left masked, takes a new one, drops one removed', () => {
    const i = container();
    const { body } = recreatePlan(i, IMAGE, { ...untouched(i), env: [`TOKEN=${MASK}`, 'TZ=Europe/Berlin', 'NEW=1'] }, HOST);
    expect(body.Env).toEqual(['TOKEN=secret', 'TZ=Europe/Berlin', 'NEW=1']);
    expect(() => recreatePlan(i, IMAGE, { ...untouched(i), env: [`OTHER=${MASK}`] }, HOST)).toThrow(/give it a value/);
  });
  it('leaves a port the form cannot show alone until the ports are changed', () => {
    const i = container({ HostConfig: { PortBindings: { '80/tcp': [{ HostIp: '', HostPort: '' }] } } });
    expect(settingsOf(i, IMAGE).ports).toEqual([]);
    expect(recreatePlan(i, IMAGE, untouched(i), HOST).body.HostConfig.PortBindings).toEqual({ '80/tcp': [{ HostIp: '', HostPort: '' }] });
  });
  it('gives devices and privileges, and takes them away again', () => {
    const i = container();
    const given = recreatePlan(i, IMAGE, { ...untouched(i), gpu: 'dri', devices: ['/dev/ttyUSB0'], privileged: true, capAdd: ['NET_ADMIN'] }, HOST, [44]).body;
    expect(given.HostConfig).toMatchObject({ Privileged: true, CapAdd: ['NET_ADMIN'], GroupAdd: ['44'] });
    expect(given.HostConfig.Devices.map((d: { PathOnHost: string }) => d.PathOnHost)).toEqual(['/dev/ttyUSB0', '/dev/dri']);
    // Made by a version before 1.0.314 (its label of the old name): made again with the label of the new one.
    expect(given.Labels).toEqual({ 'traefik.enable': 'true', 'servix.created-by': 'servix' });
    const had = container({ HostConfig: { ...given.HostConfig, MaskedPaths: null } });
    expect(settingsOf(had, IMAGE)).toMatchObject({ gpu: 'dri', devices: ['/dev/ttyUSB0'], privileged: true, capAdd: ['NET_ADMIN'] });
    const taken = recreatePlan(had, IMAGE, { ...untouched(had), gpu: undefined, devices: [], privileged: false, capAdd: [] }, HOST).body.HostConfig;
    expect(taken.Privileged).toBe(false);
    for (const k of ['Devices', 'CapAdd', 'MaskedPaths']) expect(k in taken, k).toBe(false);
  });
  it('does not rewrite the extra settings for a different order of the same things', () => {
    const i = container({ HostConfig: { CapAdd: ['SYS_ADMIN', 'NET_ADMIN'], DeviceRequests: [{ Driver: 'cdi', DeviceIDs: ['vendor.com/gpu=0'] }] } });
    const { body } = recreatePlan(i, IMAGE, { ...untouched(i), capAdd: ['NET_ADMIN', 'SYS_ADMIN'] }, HOST);
    expect(body.HostConfig.DeviceRequests).toEqual(i.HostConfig.DeviceRequests);
  });
  it('sets and lifts limits', () => {
    const i = container({ HostConfig: { Memory: 512 * 1024 ** 2, MemorySwap: -1, NanoCpus: 8e9, CpuQuota: 50000 } });
    const same = recreatePlan(i, IMAGE, { ...untouched(i), memoryMb: 512 }, HOST).body.HostConfig;
    // NanoCpus as large as the server was "no limit" written on a container changed in place
    expect(same).toMatchObject({ Memory: 512 * 1024 ** 2, MemorySwap: -1, NanoCpus: 0, CpuQuota: 50000 });
    const set = recreatePlan(i, IMAGE, { ...untouched(i), memoryMb: 0, cpus: 1.5 }, HOST).body.HostConfig;
    expect(set).toMatchObject({ Memory: 0, MemorySwap: 0, NanoCpus: 1.5e9, CpuQuota: 0 });
  });
  it('keeps the second network, the fixed address and the other names of a container', () => {
    const i = container({ HostConfig: { NetworkMode: 'apps' }, NetworkSettings: { Networks: { apps: { IPAMConfig: { IPv4Address: '172.30.0.5' }, Aliases: ['www', 'abcdef012345'] }, db: { IPAMConfig: null, Aliases: ['abcdef012345'] } } } });
    const kept = recreatePlan(i, IMAGE, untouched(i), HOST);
    expect(kept.body.NetworkingConfig).toEqual({ EndpointsConfig: { apps: { IPAMConfig: { IPv4Address: '172.30.0.5' }, Aliases: ['www'] } } });
    expect(kept.networks).toEqual([{ name: 'db', endpoint: {} }]);
    const moved = recreatePlan(i, IMAGE, { ...untouched(i), network: 'db' }, HOST);
    expect(moved.body.HostConfig.NetworkMode).toBe('db');
    expect(moved.body.NetworkingConfig).toBeUndefined();
    expect(moved.networks).toEqual([]);
  });
  it('maps no ports on the server’s own network', () => {
    const i = container();
    const { body, networks } = recreatePlan(i, IMAGE, { ...untouched(i), network: 'host' }, HOST);
    expect(body.HostConfig).toMatchObject({ NetworkMode: 'host', PortBindings: {} });
    expect(body.ExposedPorts).toBeUndefined();
    expect(networks).toEqual([]);
  });
  it('refuses what is not a port, a volume or a network', () => {
    const i = container();
    for (const change of [{ ports: ['80'] }, { volumes: ['nowhere'] }, { network: 'a/b' }, { image: 'nginx; rm -rf /' }, { memoryMb: 2 }]) expect(() => recreatePlan(i, IMAGE, { ...untouched(i), ...change }, HOST), JSON.stringify(change)).toThrow();
  });
});
