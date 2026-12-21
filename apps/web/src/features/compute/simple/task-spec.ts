// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogicalWorkloadSpecInput } from '@servix/validation';

import { exampleVideo, exampleFile, examplePixels } from './samples';

export function examples(t: (key: string) => string) {
  return {
    image_processing: t('Resize photos'), media_processing: t('Convert video'),
    file_processing: t('Compress files'), scientific_processing: t('Run a calculation'),
    dataset_processing: t('Add up numbers'),
  };
}

export type Example = keyof ReturnType<typeof examples>;

// The planner runs self-contained examples. No access to the user's files is implied.
export function exampleSpec(adapterId: Example, name: string, itemCount: number, local: boolean, executeSynchronously: boolean): LogicalWorkloadSpecInput {
  const spec: LogicalWorkloadSpecInput = {
    name, adapterId, category: 'data_processing', operation: 'sum', input: {},
    capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
    distributionStrategy: local ? 'local_only' : 'parallel_batch',
    sideEffects: 'none', idempotent: true, duplicateExecutionTolerant: true,
    stateOwnership: 'shared_stateless', checkpointSupport: 'none', preemptionBehavior: 'none',
    dataLocality: local ? 'strict_local' : 'any', networkSensitivity: 'low',
    cpuMillicores: 500, memoryBytes: 64 * 1024 ** 2, storageBytes: 16 * 1024 ** 2, maxDurationSec: 60,
    image: 'node:24-alpine', imageDigest: 'sha256:' + '0'.repeat(64),
    executeSynchronously, waitForCompletion: false, verificationMode: 'distributed_isolated',
  };
  const length = itemCount;
  if (adapterId === 'dataset_processing') {
    const data = Array.from({ length }, (_, i) => JSON.stringify({ id: i, value: i + 1 })).join('\n');
    return { ...spec, input: { format: 'ndjson', field: 'value', recordCount: length, schema: [{ name: 'id', type: 'number' }, { name: 'value', type: 'number' }], data } };
  }
  if (adapterId === 'scientific_processing') {
    return { ...spec, category: 'scientific', operation: 'monte_carlo_pi', image: 'servix/compute-runner:v1',
      input: { unitCount: length, iterationsPerUnit: 10000, seed: 42 } };
  }
  if (adapterId === 'file_processing') {
    const files = Array.from({ length }, (_, i) => ({ id: `chunk-${i}.txt`, ...exampleFile }));
    return { ...spec, operation: 'compress_gzip', image: 'servix/compute-runner:v1', input: { files } };
  }
  if (adapterId === 'image_processing') {
    const items = Array.from({ length }, (_, i) => ({
      id: `image-${i}`, format: 'raw', width: 4, height: 4, ...examplePixels,
    }));
    return { ...spec, category: 'image_processing', operation: 'resize', input: { items, width: 2, height: 2 } };
  }
  // One self-contained clip. The planner passes the whole segment to the video runner.
  const segments = [{
    path: 'example.mkv', codec: 'ffv1', container: 'matroska,webm', timebase: '1/1000',
    width: 32, height: 24, pixelFormat: 'yuv420p', startSec: 0, durationSec: 1,
    keyframeAligned: true, ...exampleVideo,
  }];
  return { ...spec, category: 'video_encoding', operation: 'transcode_segments', maxDurationSec: 120,
    image: 'servix/compute-runner:v1', input: { segments } };
}
