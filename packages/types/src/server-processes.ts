// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Processes: every process on the host, read from /proc. */

export interface HostProcess {
  pid: number;
  ppid: number;
  user: string;
  uid: number;
  /** top-style: 100 = one full core. */
  cpuPct: number;
  memPct: number;
  /** Bytes. */
  vsz: number;
  rss: number;
  /** R running, S sleeping, D disk wait, T stopped, t traced, Z zombie, I idle, X dead. */
  state: string;
  /** Short name (comm). */
  name: string;
  /** Full command line, or [name] for kernel threads. */
  command: string;
  kernelThread: boolean;
  /** Runs inside a container (Docker, containerd, Podman, LXC). */
  container: boolean;
  threads: number;
  nice: number;
  startedAt: string;
}

export interface ProcessCounts {
  total: number;
  running: number;
  sleeping: number;
  stopped: number;
  zombie: number;
  idle: number;
}

export interface ProcessList {
  collectedAt: string;
  cores: number;
  memTotal: number;
  counts: ProcessCounts;
  processes: HostProcess[];
}

export interface ProcessDetail extends HostProcess {
  parentName: string | null;
  /** systemd unit that runs it, when there is one. */
  unit: string | null;
  /** Unit description, or a known description of the program. */
  description: string | null;
  exe: string | null;
  cwd: string | null;
  openFiles: number;
}

export interface ProcessEnvVar {
  key: string;
  value: string;
  /** Looks like a secret: the value is hidden. */
  masked: boolean;
}

export interface ProcessOpenFile {
  fd: string;
  target: string;
  type: 'file' | 'socket' | 'pipe' | 'device' | 'anon' | 'other';
}

export interface ProcessSocket {
  proto: 'tcp' | 'tcp6' | 'udp' | 'udp6' | 'unix';
  local: string;
  remote: string;
  state: string;
}

export type ProcessSignal = 'TERM' | 'KILL' | 'HUP' | 'INT' | 'QUIT' | 'STOP' | 'CONT' | 'USR1' | 'USR2';

export interface ProcessSignalResult {
  sent: number[];
  failed: { pid: number; reason: string }[];
}
