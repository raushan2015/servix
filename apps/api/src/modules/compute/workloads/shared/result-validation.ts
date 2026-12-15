// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { ComputeWorkloadOutputArtifactView } from '@servix/types';

export function outputFailure(
  declarations: unknown,
  files: ComputeWorkloadOutputArtifactView[],
  storageBytes?: bigint,
): string | null {
  if (!Array.isArray(files)) return 'Invalid workload result manifest';
  let total = 0;
  const seen = new Set<string>();
  for (const file of files) {
    if (
      !file.relativePath ||
      seen.has(file.relativePath) ||
      !Number.isSafeInteger(file.sizeBytes) ||
      file.sizeBytes < 0 ||
      !/^[a-f0-9]{64}$/.test(file.sha256)
    )
      return 'Invalid workload output metadata';
    seen.add(file.relativePath);
    total += file.sizeBytes;
    if (storageBytes != null && total > storageBytes) return 'Outputs exceed reserved storage';
    if (file.dataBase64 != null) {
      const bytes = Buffer.from(file.dataBase64, 'base64');
      if (
        bytes.length !== file.sizeBytes ||
        createHash('sha256').update(bytes).digest('hex') !== file.sha256
      ) {
        return 'Inline workload output failed integrity verification';
      }
    }
  }
  if (Array.isArray(declarations)) {
    for (const declaration of declarations) {
      const file = files.find((f) => f.relativePath === declaration.relativePath);
      if (declaration.required && !file)
        return `Missing required output: ${declaration.relativePath}`;
      if (file && declaration.maxBytes != null && file.sizeBytes > declaration.maxBytes) {
        return `Output exceeds declared size: ${file.relativePath}`;
      }
    }
  }
  return null;
}
