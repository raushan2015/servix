// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PlannedPartitionSpec } from './adapter.types.js';
import { executeDatasetPartitionReference } from './dataset-processing.adapter.js';
import { executeFilePartition } from './file-processing.adapter.js';
import { executeImageTransformReference } from './image-processing.adapter.js';
import { executeMediaPartition } from './media-processing.adapter.js';
import { executeScientificPartitionReference } from './scientific-processing.adapter.js';

/** Input is already sliced by the origin. Keep original bounds on the returned partial. */
export async function executePreparedPartition(
  adapterId: string,
  partition: PlannedPartitionSpec,
  workspaceDir: string,
  inputDir = workspaceDir,
) {
  const { start, end, operation, input } = partition;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= end ||
    !input ||
    !operation
  ) {
    throw new Error('Invalid partition');
  }
  const spec = { adapterId, input, operation };
  switch (adapterId) {
    case 'image_processing': {
      const result = await executeImageTransformReference(
        spec,
        input.tileGrid ? partition : { ...partition },
      );
      return { ...result, start, end };
    }
    case 'dataset_processing':
      return { ...executeDatasetPartitionReference(spec), start, end };
    case 'media_processing':
      return executeMediaPartition(spec, partition, workspaceDir, inputDir);
    case 'scientific_processing':
      return executeScientificPartitionReference(spec, partition);
    case 'file_processing':
      return executeFilePartition(spec, partition, inputDir);
    default:
      throw new Error('Unknown built-in adapter: ' + adapterId);
  }
}

const isCliEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  (/runner\.mjs$/.test(process.argv[1]) ||
    /partition-runner\.(ts|js|mjs)$/.test(process.argv[1]) ||
    (import.meta as { main?: boolean }).main === true);

if (isCliEntry && process.argv[2]) {
  const inputDir = process.env.INPUT_DIR ?? process.env.WORKSPACE_DIR ?? '/workspace/inputs';
  const outputDir = process.env.OUTPUT_DIR ?? process.env.WORKSPACE_DIR ?? '/workspace/outputs';
  const serialized =
    process.argv[3] ?? (await readFile(join(inputDir, 'partition.json'), 'utf8'));
  const partial = await executePreparedPartition(
    process.argv[2],
    JSON.parse(serialized),
    outputDir,
    inputDir,
  );
  await writeFile(join(outputDir, 'partial.json'), JSON.stringify(partial), {
    flag: 'wx',
    mode: 0o600,
  });
}
