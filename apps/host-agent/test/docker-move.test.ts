// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import { engine, engineJson } from '../src/docker/engine.js';
import { readMoveSource, stopMovedSource } from '../src/docker/move-source.js';
import { receiveContainer } from '../src/docker/move-destination.js';

vi.mock('../src/docker/engine.js', () => ({ engine: vi.fn(), engineJson: vi.fn() }));
const id = 'a'.repeat(64);
const raw = {
  Id: id, Image: 'sha256:' + 'b'.repeat(64), Name: '/photos', Mounts: [], State: { Status: 'running', StartedAt: 'now' },
  HostConfig: { NetworkMode: 'bridge', ReadonlyRootfs: true, RestartPolicy: { Name: 'unless-stopped', MaximumRetryCount: 0 } },
  Config: { Image: 'photos:stable', Env: ['VALUE=private'], Entrypoint: null, Cmd: ['serve'], User: '1000', WorkingDir: '/' },
};
const image = { Architecture: 'amd64', Os: 'linux', Size: 12000000, Id: raw.Image };
it('keeps the environment out of public inspection and rejects changed source instances', async () => {
  vi.mocked(engineJson).mockResolvedValueOnce(raw).mockResolvedValueOnce(image);
  const { info, settings } = await readMoveSource(id);
  expect(JSON.stringify(info)).not.toContain('private');
  expect(settings.Env).toEqual(raw.Config.Env);
  vi.mocked(engineJson).mockResolvedValueOnce(raw).mockResolvedValueOnce(image);
  await expect(stopMovedSource(id, { ...info, startedAt: 'earlier' })).rejects.toThrow(/source changed/);
  expect(engine).not.toHaveBeenCalled();
});
it.each([{ Name: '/servix-api' }, { Mounts: [{ Type: 'volume' }] }, { HostConfig: { Privileged: true } },
  { HostConfig: { NetworkMode: 'host' } }, { State: { Status: 'paused' } }])('rejects protected or host-dependent sources', async change => {
  vi.mocked(engineJson).mockResolvedValueOnce({ ...raw, ...change });
  await expect(readMoveSource(id)).rejects.toThrow();
});
it('refuses missing and corrupt chunks without creating a container', async () => {
  vi.mocked(engineJson).mockResolvedValueOnce(raw).mockResolvedValueOnce(image);
  const { info, settings } = await readMoveSource(id);
  vi.mocked(engineJson).mockResolvedValueOnce({ Os: 'linux', Arch: 'amd64' }).mockResolvedValueOnce([]);
  vi.mocked(engine).mockResolvedValueOnce({ status: 404, body: Buffer.from('{}') });
  await receiveContainer(id, { action: 'begin', info });
  try {
    const data = Buffer.from('bad image').toString('base64');
    await expect(receiveContainer(id, { action: 'chunk', offset: 1, data })).rejects.toThrow(/chunk/);
    await receiveContainer(id, { action: 'chunk', offset: 0, data });
    await expect(receiveContainer(id, { action: 'launch', settings, digest: '0'.repeat(64) })).rejects.toThrow(/verification/);
    await expect(receiveContainer(id, { action: 'commit' })).rejects.toThrow(/startup/);
  } finally {
    await receiveContainer(id, { action: 'abort' });
  }
  expect(vi.mocked(engineJson).mock.calls.every(([method]) => method === 'GET')).toBe(true);
});
