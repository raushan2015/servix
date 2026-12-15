// Author: RAUSHAN KUMAR CHAUDHARY
import type { OsFamily } from '@servix/types';

/**
 * Where Servix keeps Node.js and the agent CLIs that come as npm packages. Nothing is installed into system
 * folders except prerequisites through the OS package manager. Unraid's root lives in RAM, so its tools go to the array.
 */
export function toolsDir(family: OsFamily): string {
  if (process.env.HOST_TOOLS_DIR) return process.env.HOST_TOOLS_DIR;
  return family === 'unraid' ? '/mnt/user/appdata/servix/tools' : '/opt/servix/tools';
}

/**
 * The home folder the agent CLIs are installed for and keep their sign-ins in: root's own, so that what Servix
 * installs is the same program, with the same sign-in, that a person finds in any terminal of the server.
 * Unraid's /root is lost at every restart, so there a folder on the array takes its place.
 */
export function agentHome(family: OsFamily): string {
  const set = process.env.HOST_AGENT_HOME;
  if (set && /^\/[\w./-]{1,200}$/.test(set) && !set.split('/').includes('..')) return set;
  return family === 'unraid' ? '/mnt/user/appdata/servix/home' : '/root';
}

/**
 * Isolated base directory owned by `servix-hermes` for the Servix-managed Hermes Agent runtime
 * (`install/`, `home/`, `.local/`, `chat/`, `chat-sessions.json`).
 */
export function hermesBaseDir(family: OsFamily): string {
  const set = process.env.HOST_HERMES_DIR;
  if (set && /^\/[\w./-]{1,200}$/.test(set) && !set.split('/').includes('..')) return set;
  return family === 'unraid' ? '/mnt/user/appdata/servix/hermes' : '/var/lib/servix/hermes';
}

/** PATH for everything Servix runs for the agent CLIs: installs under the home folder, npm CLIs, Node, then the system. */
export const runtimePath = (tools: string, home: string) =>
  [`${home}/.local/bin`, `${tools}/npm/bin`, `${tools}/node/bin`, '/opt/servix/node/bin', '/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin'].join(':');

export const runtimeEnv = (tools: string, home: string): Record<string, string> => ({
  HOME: home,
  PATH: runtimePath(tools, home),
  NPM_CONFIG_PREFIX: `${tools}/npm`,
  NPM_CONFIG_UPDATE_NOTIFIER: 'false',
  // An update is the person's own click on AI Agents, not something a program does to itself in the middle of an answer.
  DISABLE_AUTOUPDATER: '1',
  // The Archify skill of the library is a pinned copy: it does not ask its maker's site for newer releases.
  ARCHIFY_UPDATE_CHECK_DISABLED: '1',
  LANG: 'C.UTF-8',
});
