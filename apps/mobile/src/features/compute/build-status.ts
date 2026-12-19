// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiView } from '@servix/types';
import { tk } from '@/lib/i18n';

export const phases = {
  off: tk('Off'), preparing: tk('Setting up your server'), ready: tk('Ready for builds'),
  waiting: tk('Waiting for space'), running: tk('Building'), paused: tk('Paused to protect your apps'),
  finishing: tk('Finishing the current build'),
} as const;

export function buildStatus(view: CiView) {
  if (view.phase === 'off' && view.legacy) return tk('Using your previous runner');
  if (view.phase === 'error') return tk('Needs attention');
  return phases[view.phase];
}

export const advice = {
  unsupported: tk('This server needs Linux, KVM and the Ubuntu guest tools.'),
  github: tk('Check that GitHub is connected and has access to your projects.'),
  disk: tk('Free up at least 63 GB on this server.'),
  legacy: tk('Waiting for the previous runner to finish.'),
  capacity: tk('Your apps are using the server. Builds will resume automatically.'),
  guest: tk('The test machine could not start. Servix will try again.'),
  policy: tk('Builds are blocked by your resource sharing or protection settings.'),
} as const;
