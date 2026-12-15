// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Services: daemons on any init system. */

export type InitSystem = 'systemd' | 'openrc' | 'sysvinit' | 'slackware';
export type HostServiceState = 'running' | 'exited' | 'stopped' | 'failed' | 'unknown';
export type ServiceStartup = 'enabled' | 'disabled' | 'static' | 'masked' | 'indirect' | 'generated' | 'unknown';

export interface HostService {
  /** Name without ".service" ("ssh"). */
  name: string;
  /** What the init system calls it ("ssh.service", "/etc/init.d/ssh", "rc.sshd"). */
  unit: string;
  description: string;
  state: HostServiceState;
  /** systemd sub-state ("running", "dead", "exited", "auto-restart"). */
  sub: string;
  startup: ServiceStartup;
  /** Stopping or disabling it would take the server (or Servix) down: refused here. */
  protected: boolean;
  /** Created with Custom Service (can be deleted here). */
  custom: boolean;
}

export interface ServiceHealth {
  name: string;
  label: string;
  state: HostServiceState;
}

export interface ServicesOverview {
  init: InitSystem | null;
  services: HostService[];
  /** systemctl is-system-running ("running", "degraded"…). */
  systemState: string | null;
  /** Services that matter for this server, when present. */
  health: ServiceHealth[];
  /** Absolute paths of runtimes found on the host (node, python3, docker…), for Service Templates. */
  runtimes: Record<string, string>;
}

export interface HostServiceDetail extends HostService {
  activeSince: string | null;
  mainPid: number | null;
  /** Process name of the main PID ("sshd"). */
  mainName: string | null;
  memoryBytes: number | null;
  cpuPct: number | null;
  tasks: number | null;
  /** Unit file or init script. */
  file: string | null;
  docs: string[];
  requires: string[];
  wants: string[];
  after: string[];
  wantedBy: string[];
  requiredBy: string[];
  execStart: string | null;
  user: string | null;
  restart: string | null;
  type: string | null;
  canReload: boolean;
  /** `systemctl cat` / the init script. */
  unitText: string;
  /** Drop-in override file for edits (systemd). */
  overridePath: string | null;
}

export interface CustomServiceInput {
  name: string;
  description: string;
  execStart: string;
  workingDirectory?: string;
  user?: string;
  environment?: string[];
  restart: 'always' | 'on-failure' | 'no';
  after?: string;
  enable: boolean;
  start: boolean;
}
