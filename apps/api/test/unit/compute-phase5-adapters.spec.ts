// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, it, expect } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ComputeAdapterRegistryService } from '../../src/modules/compute/adapters/adapter-registry.service.js';
import { analyzeWorkloadCapabilities } from '../../src/modules/compute/adapters/capability-analyzer.service.js';
import {
  ImageProcessingAdapter,
  executeImageTransformReference,
} from '../../src/modules/compute/adapters/image-processing.adapter.js';
import {
  DatasetProcessingAdapter,
  executeDatasetPartitionReference,
} from '../../src/modules/compute/adapters/dataset-processing.adapter.js';
import {
  MediaProcessingAdapter,
  buildFfmpegSegmentCommands,
  probeMediaCompatibilityWithFfprobe,
  verifyConcatenatedMedia,
} from '../../src/modules/compute/adapters/media-processing.adapter.js';
import { executePreparedPartition } from '../../src/modules/compute/adapters/partition-runner.js';
import { sha256, digestJson } from '../../src/modules/compute/adapters/integrity.js';
import type { LogicalWorkloadInput } from '../../src/modules/compute/adapters/adapter.types.js';

const nodes = [
  { nodeId: 'a', effectiveCpuMillicores: 1000 },
  { nodeId: 'b', effectiveCpuMillicores: 1000 },
];
const safe = {
  sideEffects: 'none',
  duplicateExecutionTolerant: true,
  stateOwnership: 'shared_stateless',
  dataLocality: 'any',
  idempotent: true,
} as const;
const pixels = Buffer.concat([
  Buffer.from('P6\n2 1\n255\n'),
  Buffer.from([10, 20, 30, 40, 50, 60]),
]);
const items = ['z', 'a', 'b'].map((id) => ({
  id,
  format: 'ppm',
  bytes: pixels.length,
  dataBase64: pixels.toString('base64'),
  sha256: sha256(pixels),
}));
const image = {
  ...safe,
  adapterId: 'image_processing',
  operation: 'resize',
  input: { items, width: 1, height: 1 },
};
const adapter = new ImageProcessingAdapter();
const artifact = (data: unknown) => {
  const bytes = Buffer.from(JSON.stringify(data));
  return { bytes, sha256: sha256(bytes) };
};
describe('capabilities and registry', () => {
  it('keeps unknown and undeclared workloads local even under heavy load', () => {
    for (const spec of [{ cpuMillicores: 64000, memoryBytes: 2 ** 34 }, image]) {
      const result = analyzeWorkloadCapabilities(spec);
      expect(result.capabilities).toEqual(['local_only']);
      expect(result.reasons.length).toBeGreaterThan(0);
    }
    expect(
      analyzeWorkloadCapabilities({ ...image, ...{ sideEffects: undefined } }, adapter)
        .capabilities,
    ).toContain('local_only');
    expect(
      analyzeWorkloadCapabilities({ ...image, operation: 'unknown' }, adapter).capabilities,
    ).toContain('local_only');
  });
  it.each([
    { sideEffects: 'external_non_idempotent' },
    { sideEffects: 'unknown' },
    { stateOwnership: 'local_host_state' },
    { stateOwnership: 'external_stateful' },
    { dataLocality: 'strict_local' },
    { capabilities: ['local_only'] },
  ] as const)('honors restrictive declarations %j', (change) => {
    const result = analyzeWorkloadCapabilities({ ...image, ...change }, adapter);
    expect(result.capabilities).toContain('local_only');
    for (const flag of ['partitionable', 'replicable', 'restartable', 'stateless'])
      expect(result.capabilities).not.toContain(flag);
  });
  it('resolves versions, inspects compatible inputs and permits extensions', () => {
    const registry = new ComputeAdapterRegistryService();
    expect(registry.listAdapters()).toHaveLength(5);
    expect(registry.resolveForWorkload(image)?.version).toBe('1.0.0');
    expect(registry.resolveForWorkload({ ...image, adapterVersion: '9' })).toBeUndefined();
    expect(registry.inspectWorkload(image).capabilities).toContain('partitionable');
    expect(adapter.supportsReplication(image)).toBe(true);
    expect(adapter.supportsCheckpoint(image)).toBe(false);
    expect(
      adapter.supportsRetry({ ...image, duplicateExecutionTolerant: false, idempotent: false }),
    ).toBe(false);
    class Extra extends ImageProcessingAdapter {
      override readonly adapterId = 'extra';
    }
    registry.registerAdapter(new Extra());
    expect(registry.getAdapter('extra')).toBeInstanceOf(Extra);
    expect(() => registry.registerAdapter(new Extra())).toThrow();
  });
  it('prepares only assigned input and estimates transfer and compute cost', async () => {
    const [p] = adapter.createPartitions(image, { nodes }).partitions;
    expect(adapter.estimateTransferRequirements(image, p).inputBytes).toBe(2 * pixels.length);
    expect(adapter.estimateResources(image).storageBytes).toBeGreaterThan(0);
    expect(
      adapter.estimateExecutionTime(image, { effectiveCpuMillicores: 1000, arch: 'x64' })
        .estimatedMs,
    ).toBeGreaterThan(0);
    const task = await adapter.prepareExecution(p, {});
    expect(task.outputDeclarations[0].format).toBe('json');
    expect(p.input?.items).toHaveLength(2);
  });
});
describe('image reference', () => {
  async function run(spec: LogicalWorkloadInput) {
    const parts = adapter.createPartitions(spec, { nodes }).partitions;
    const partials = await Promise.all(
      parts
        .reverse()
        .map(async (p) =>
          adapter.collectPartialResults(p.partitionId, 'a', [
            artifact(await executeImageTransformReference(spec, p)),
          ]),
        ),
    );
    return adapter.aggregateResults(spec, partials);
  }
  it('produces identical ordered dimensions, pixels and SHA-256 locally and distributed', async () => {
    const bundle = await run(image);
    const expected = Buffer.concat([Buffer.from('P6\n1 1\n255\n'), Buffer.from([10, 20, 30])]);
    expect(bundle.output.manifest).toEqual((await executeImageTransformReference(image)).manifest);
    expect(bundle.output.manifest[0]).toMatchObject({
      id: 'z',
      width: 1,
      height: 1,
      sha256: sha256(expected),
      bytes: expected.length,
    });
    expect((await adapter.verifyResult(image, bundle)).verified).toBe(true);
    bundle.output.manifest[0].width = 99;
    expect((await adapter.verifyResult(image, bundle)).verified).toBe(false);
    await expect(
      adapter.collectPartialResults('p', 'a', [{ ...artifact({}), sha256: 'bad' }]),
    ).rejects.toThrow(/checksum/i);
  });
  it('requires tile declaration and a safe grid and reassembles pixels in order', async () => {
    const tiled = {
      ...image,
      operation: 'tiled_filter',
      input: { items: items.slice(0, 1), tileGrid: { rows: 1, columns: 2 } },
    };
    expect(() => adapter.createPartitions(tiled, { nodes })).toThrow(/tile/i);
    const safeTiles = { ...tiled, input: { ...tiled.input, tileSafe: true } };
    expect(adapter.createPartitions(safeTiles, { nodes }).partitions).toHaveLength(2);
    expect((await run(safeTiles)).output.manifest).toEqual(
      (await executeImageTransformReference(safeTiles)).manifest,
    );
    expect(
      adapter.createPartitions(
        { ...image, input: { ...image.input, items: [items[0]] } },
        { nodes },
      ).partitions,
    ).toHaveLength(1);
  });
  it('checks input digests and converts P3 into binary P5', async () => {
    const bytes = Buffer.from('P3\n1 1\n255\n255 255 255\n');
    const item = {
      ...items[0],
      dataBase64: bytes.toString('base64'),
      bytes: bytes.length,
      sha256: sha256(bytes),
    };
    const result = await executeImageTransformReference({
      ...image,
      operation: 'convert_format',
      input: { items: [item], outputFormat: 'pgm' },
    });
    expect(result.manifest[0].sha256).toBe(sha256(Buffer.from('P5\n1 1\n255\n\xff', 'latin1')));
    await expect(
      executeImageTransformReference({
        ...image,
        input: { ...image.input, items: [{ ...item, sha256: '0'.repeat(64) }] },
      }),
    ).rejects.toThrow(/checksum/i);
  });
});
const dataset = new DatasetProcessingAdapter();
const rows = [1, 2, 3, 4, 5].map((n) => ({ n, label: 'a,b' }));
const input = {
  format: 'ndjson',
  schema: [
    { name: 'n', type: 'number' },
    { name: 'label', type: 'string' },
  ],
  recordCount: 5,
  field: 'n',
  data: rows.map((r) => JSON.stringify(r)).join('\n'),
};
const dataSpec = { ...safe, adapterId: 'dataset_processing', operation: 'sum', input };
describe('dataset reference', () => {
  async function run(spec: LogicalWorkloadInput) {
    const { partitions } = dataset.createPartitions(spec, { nodes });
    const partials = await Promise.all(
      partitions
        .reverse()
        .map((p) =>
          dataset.collectPartialResults(p.partitionId, 'a', [
            artifact(executeDatasetPartitionReference(spec, p)),
          ]),
        ),
    );
    const bundle = await dataset.aggregateResults(spec, partials);
    expect((await dataset.verifyResult(spec, bundle)).verified).toBe(true);
    expect(bundle.checksumSha256).toBe(digestJson(bundle.output));
    return bundle.output;
  }
  it.each([
    ['sum', 15],
    ['count', 5],
    ['min', 1],
    ['max', 5],
    ['avg', 3],
  ] as const)('combines %s without averaging averages', async (operation, value) => {
    const spec = { ...dataSpec, operation };
    expect((await run(spec)).value).toBe(value);
    expect(executeDatasetPartitionReference(spec).count).toBe(5);
  });
  it('filters, maps and aggregates CSV with quoted fields', async () => {
    const csv = {
      ...input,
      data: 'n,label\n' + rows.map((r) => r.n + ',"a,b"').join('\n'),
      format: 'csv',
      filter: { field: 'n', op: 'gt', value: 2 },
      map: { field: 'n', multiply: 2 },
    };
    const spec = { ...dataSpec, operation: 'map', input: csv };
    const result = await run(spec);
    expect(result.records).toEqual(executeDatasetPartitionReference(spec).records);
    expect(result.records?.map((r) => r.n)).toEqual([6, 8, 10]);
    expect((await run({ ...spec, operation: 'sum' })).value).toBe(24);
    expect(
      (await run({ ...spec, operation: 'filter', input: { ...csv, map: undefined } })).records,
    ).toHaveLength(3);
  });
  it('honors explicit byte, record and file boundaries', async () => {
    const end = Buffer.byteLength(input.data),
      mid = Buffer.byteLength(input.data.split('\n')[0]) + 1;
    for (const source of [
      {
        byteRanges: [
          { offsetStart: 0, offsetEnd: mid },
          { offsetStart: mid, offsetEnd: end },
        ],
      },
      {
        recordRanges: [
          { start: 0, end: 1 },
          { start: 1, end: 5 },
        ],
      },
      {
        files: [
          { id: 'x', data: input.data.slice(0, mid) },
          { id: 'y', data: input.data.slice(mid) },
        ],
      },
    ]) {
      expect(
        (await run({ ...dataSpec, input: { ...input, recordCount: undefined, ...source } })).value,
      ).toBe(15);
    }
  });
  it('rejects invalid schema, unsafe operations and missing partitions', async () => {
    for (const operation of [
      'window_function',
      'global_median_exact',
      'arbitrary_sql_join',
      'stateful_cursor',
    ]) {
      expect(dataset.validateCompatibility({ ...dataSpec, operation }).compatible).toBe(false);
    }
    expect(() =>
      executeDatasetPartitionReference({
        ...dataSpec,
        input: { ...input, data: '{"n":"bad"}', recordCount: 1 },
      }),
    ).toThrow(/schema/i);
    await expect(dataset.aggregateResults(dataSpec, [])).rejects.toThrow();
  });
});
const media = new MediaProcessingAdapter();
const segment = {
  codec: 'ffv1',
  container: 'matroska',
  width: 64,
  height: 64,
  pixelFormat: 'yuv420p',
  timebase: '1/1000',
  keyframeAligned: true,
  durationSec: 1,
  startSec: 0,
  path: 'a.mkv',
};
const mediaSpec = {
  ...safe,
  adapterId: 'media_processing',
  operation: 'concat_verify',
  input: { segments: [segment, { ...segment, path: 'b.mkv', startSec: 1 }] },
};
describe('media', () => {
  it.each([
    { codec: 'h264' },
    { width: 100 },
    { pixelFormat: 'rgb24' },
    { startSec: 2 },
    { keyframeAligned: false },
    { sampleRate: 12000 },
    { timebase: '1/500' },
  ])('rejects incompatible segments %j', (change) => {
    const spec = {
      ...mediaSpec,
      input: { segments: [segment, { ...mediaSpec.input.segments[1], ...change }] },
    };
    expect(media.validateCompatibility(spec).compatible).toBe(false);
    expect(
      media.validateCompatibility({ ...spec, input: { ...spec.input, reencodeToUniform: true } })
        .compatible,
    ).toBe(true);
  });
  it('round trips synthetic video and audio with ffmpeg and checks duration and codecs', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'servix-media-'));
    const run = promisify(execFile);
    try {
      for (const name of ['a.mkv', 'b.mkv']) {
        await run('ffmpeg', [
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          'color=c=red:s=64x64:r=10:d=1',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:duration=1',
          '-c:v',
          'ffv1',
          '-g',
          '1',
          '-c:a',
          'pcm_s16le',
          join(dir, name),
        ]);
      }
      const probe = await probeMediaCompatibilityWithFfprobe(join(dir, 'a.mkv'));
      expect(probe).toMatchObject({
        codec: 'ffv1',
        width: 64,
        sampleRate: 44100,
        keyframeAligned: true,
      });
      const commands = buildFfmpegSegmentCommands(
        {
          ...mediaSpec,
          operation: 'audio_extract_segments',
          input: { segments: [{ ...segment, ...probe }] },
        },
        dir,
      );
      await run('ffmpeg', commands[0]);
      await rm(join(dir, 'segment-0.mkv'));
      const spec = {
        ...mediaSpec,
        input: {
          segments: mediaSpec.input.segments.map((s) => ({ ...s, ...probe, startSec: s.startSec })),
        },
      };
      const { partitions } = media.createPartitions(spec, { nodes });
      const partials = await Promise.all(
        partitions.map(async (partition) => {
          const result = await executePreparedPartition(media.adapterId, partition, dir);
          const bytes = await readFile(join(dir, 'segment-' + partition.start + '.mkv'));
          const manifest = artifact(result);
          await expect(
            media.collectPartialResults(partition.partitionId, 'a', [
              manifest,
              { bytes, sha256: 'bad' },
            ]),
          ).rejects.toThrow(/checksum/i);
          return media.collectPartialResults(partition.partitionId, 'a', [
            manifest,
            { bytes, sha256: sha256(bytes) },
          ]);
        }),
      );
      const bundle = await media.aggregateResults(spec, partials.reverse());
      expect(bundle.output.durationSec).toBe(2);
      await writeFile(
        join(dir, 'list.txt'),
        bundle.output.segments.map((s) => "file '" + s.path + "'\n").join(''),
      );
      const file = join(dir, 'output.mkv');
      await run('ffmpeg', [
        '-v',
        'error',
        '-f',
        'concat',
        '-safe',
        '1',
        '-i',
        join(dir, 'list.txt'),
        '-c',
        'copy',
        file,
      ]);
      expect((await verifyConcatenatedMedia(file, { ...probe, durationSec: 2 })).verified).toBe(
        true,
      );
      expect((await verifyConcatenatedMedia(file, { ...probe, durationSec: 3 })).verified).toBe(
        false,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

it('refuses unsafe subdivision at the adapter boundary', () => {
  const local = { ...image, sideEffects: 'unknown' as const };
  expect(() => adapter.createPartitions(local, { nodes })).toThrow(/partition/i);
  const single = { ...image, input: { ...image.input, items: [items[0]] } };
  expect(analyzeWorkloadCapabilities(single, adapter).capabilities).not.toContain('partitionable');
});
it('preserves exact decimal totals across cancellation and uneven partition boundaries', async () => {
  const data = [1e16, 1, -1e16, 1].map((n) => JSON.stringify({ n, label: 'a' })).join('\n');
  const spec = { ...dataSpec, input: { ...input, data, recordCount: 4 } };
  const { partitions } = dataset.createPartitions(spec, { nodes });
  const results = await Promise.all(
    partitions.map((p) =>
      dataset.collectPartialResults(p.partitionId, 'attempt', [
        artifact(executeDatasetPartitionReference(spec, p)),
      ]),
    ),
  );
  expect((await dataset.aggregateResults(spec, results)).output.value).toBe(2);
  expect(executeDatasetPartitionReference(spec).sum).toBe(2);
});
it('runs prepared partitions with only their own materialized input', async () => {
  for (const implementation of [dataset, adapter]) {
    const spec = implementation === dataset ? dataSpec : image;
    const { partitions } = implementation.createPartitions(spec, { nodes });
    expect(implementation.validatePartitions(spec, partitions).valid).toBe(true);
    const second = partitions[1];
    const task = await implementation.prepareExecution(second, {});
    expect(task.command[0]).toBe('node');
    const output = await executePreparedPartition(implementation.adapterId, second, '.');
    const reference =
      implementation === dataset
        ? executeDatasetPartitionReference(spec, second)
        : await executeImageTransformReference(spec, second);
    expect(output).toEqual(reference);
  }
});
