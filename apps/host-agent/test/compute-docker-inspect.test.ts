// Author: RAUSHAN KUMAR CHAUDHARY
import { expect, it, vi } from 'vitest';
import { engine } from '../src/docker/engine.js';
import { inspectContainer } from '../src/compute/runtime/docker-inspect.js';

vi.mock('../src/docker/engine.js', () => ({ engine: vi.fn() }));
vi.mock('../src/host-cmd.js', () => ({ hostCmd: vi.fn(() => { throw new Error('Unexpected CLI polling'); }) }));

const id = 'a'.repeat(64);
const reply = (status: number, data: unknown) => ({
  status, body: Buffer.from(JSON.stringify(data)),
});

it('reads status directly from the local Engine and validates both ID and allocation', async () => {
  const record = { Id: id, Config: { Labels: { 'servix.compute.allocation': 'job' } } };
  vi.mocked(engine).mockResolvedValue(reply(200, record));
  expect(await inspectContainer(id, 'job')).toEqual(record);
  await expect(inspectContainer(id, 'other')).rejects.toThrow(/ownership/);
  await expect(inspectContainer('b'.repeat(64), 'job')).rejects.toThrow(/ownership/);
});

it('distinguishes a missing container from a missing route or daemon error', async () => {
  vi.mocked(engine).mockResolvedValueOnce(reply(404, { message: 'No such container: ' + id }))
    .mockResolvedValueOnce(reply(404, { message: 'unknown endpoint' }))
    .mockResolvedValueOnce(reply(500, {}));
  expect(await inspectContainer(id, 'job')).toBeNull();
  await expect(inspectContainer(id, 'job')).rejects.toThrow();
  await expect(inspectContainer(id, 'job')).rejects.toThrow();
});
