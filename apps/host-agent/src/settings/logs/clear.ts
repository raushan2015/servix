// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogSource } from '@servix/types';
import { engineJson, ref } from '../../docker/engine.js';
import { hostCmdOk } from '../../host-cmd.js';
import { bad } from '../../http.js';

/**
 * Delete Logs: empty a log file (truncate, so the writing program keeps its
 * handle), a container's json log, or the archived system journal.
 */
export async function clearLogs(source: LogSource): Promise<{ ok: true }> {
  if (!source.deletable) throw bad('NOT_DELETABLE', 'These entries live in the system journal — delete the System journal instead');
  if (source.kind === 'file') await hostCmdOk(['truncate', '-s', '0', source.path!]);
  else if (source.kind === 'docker') {
    const info = await engineJson<{ LogPath?: string; HostConfig?: { LogConfig?: { Type?: string } } }>('GET', `/containers/${ref(source.id.slice('docker:'.length))}/json`);
    if (info.HostConfig?.LogConfig?.Type !== 'json-file' || !info.LogPath) throw bad('NOT_DELETABLE', 'Only containers using the json-file log driver can be cleared');
    await hostCmdOk(['truncate', '-s', '0', info.LogPath]);
  } else if (source.id === 'journal') {
    // Close the active files, then drop every archived one.
    await hostCmdOk(['journalctl', '--rotate'], 60_000);
    await hostCmdOk(['journalctl', '--vacuum-time=1s'], 120_000);
  } else throw bad('NOT_DELETABLE', 'This log cannot be deleted');
  return { ok: true };
}
