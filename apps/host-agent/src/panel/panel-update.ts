// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { hostCmd } from '../host-cmd.js';
import { AgentError } from '../http.js';
import { latestTask, startHostTask } from '../settings/tasks.js';

const TITLE = 'Servix update';

/**
 * Install the newest version of the panel from the panel itself: `servix update`, run as a host task —
 * detached, with its output in a file — because the update restarts every service of Servix, this agent
 * included. Whoever asks afterwards finds the task again (latestTask).
 */
export async function startPanelUpdate(): Promise<HostTask> {
  const found = await hostCmd(['sh', '-c', 'command -v servix'], 10_000);
  if (found.code !== 0) throw new AgentError(422, 'NOT_INSTALLED', 'This copy of Servix was not installed with the installer, so it cannot update itself. Update it the way it was started.');
  return startHostTask(TITLE, 'servix update 2>&1', 45 * 60_000);
}

/** The last update started from the panel, or none (an update started before the rename ran under TECHSHAN). */
export const panelUpdate = async (): Promise<{ task: HostTask | null }> => ({
  task: (await latestTask(TITLE)) ?? (await latestTask('TECHSHAN update')),
});
