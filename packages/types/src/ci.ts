// Author: RAUSHAN KUMAR CHAUDHARY
export interface CiSettings {
  revision: number;
  enabled: boolean;
  repositories: string[];
}

export interface CiUpdate extends CiSettings {
  replaceLegacy: boolean;
  configureDefaults: boolean;
}

export interface CiRepository {
  name: string;
  private: boolean;
  previous: boolean;
}

export interface CiView {
  settings: CiSettings;
  phase: 'off' | 'preparing' | 'ready' | 'waiting' | 'running' | 'paused' | 'finishing' | 'error';
  issue: 'unsupported' | 'github' | 'disk' | 'legacy' | 'capacity' | 'guest' | 'policy' | null;
  legacy: boolean;
  cores: number;
  repository: string | null;
  lastChecked: string | null;
  needsDefaults: boolean;
}

/** Agent / API only. No GitHub credentials cross the socket. */
export interface CiDemand {
  orgId: string;
  request: string;
  cores: number;
  leaseId?: string;
  expires?: number;
  finished?: boolean;
}
