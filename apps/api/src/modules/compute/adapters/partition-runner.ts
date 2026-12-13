import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PlannedPartitionSpec } from './adapter.types.js';
import { executeDatasetPartitionReference } from './dataset-processing.adapter.js';
import { executeImageTransformReference } from './image-processing.adapter.js';
import { executeMediaPartition } from './media-processing.adapter.js';

/** Input is already sliced by the origin. Keep original bounds on the returned partial. */
export async function executePreparedPartition(
  adapterId: string,
  partition: PlannedPartitionSpec,
  workspaceDir: string,
) {
  const { start, end, operation, input } = partition;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start >= end ||
    !input ||
    !operation
  )
    throw new Error('Invalid partition');
  const spec = { adapterId, input, operation };
  switch (adapterId) {
    case 'image_processing': {
      const result = await executeImageTransformReference(
        spec,
        input.tileGrid ? partition : undefined,
      );
      return { ...result, start, end };
    }
    case 'dataset_processing':
      return { ...executeDatasetPartitionReference(spec), start, end };
    case 'media_processing':
      return executeMediaPartition(spec, partition, workspaceDir);
    default:
      throw new Error('Unknown built-in adapter');
  }
}

if (import.meta.main) {
  const workspace = process.env.WORKSPACE_DIR ?? '.';
  const serialized = process.argv[3] ?? (await readFile(join(workspace, 'partition.json'), 'utf8'));
  const partial = await executePreparedPartition(
    process.argv[2],
    JSON.parse(serialized),
    workspace,
  );
  await writeFile(join(workspace, 'partial.json'), JSON.stringify(partial), {
    flag: 'wx',
    mode: 0o600,
  });
}
