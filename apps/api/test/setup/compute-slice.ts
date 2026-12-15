// Author: RAUSHAN KUMAR CHAUDHARY
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Only stop an empty test-owned slice. An active allocation is a teardown failure.
export async function stopFixtureSlice(name: string): Promise<void> {
  if (!/^servix-p[45][a-zA-Z0-9]+[a-f0-9]{8}\.slice$/.test(name)) throw new Error('Unexpected Compute test slice');
  const path = join('/sys/fs/cgroup/servix.slice', name, 'cgroup.events');
  let events: string;
  try {
    events = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  if (!/^populated 0$/m.test(events)) throw new Error('Compute test slice is still populated');
  execFileSync('systemctl', ['stop', name], { timeout: 5_000 });
}
