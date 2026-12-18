// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function persist(path: string, data: unknown) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path + '.tmp', JSON.stringify(data), { mode: 0o600 });
  await rename(path + '.tmp', path);
}
