// Author: RAUSHAN KUMAR CHAUDHARY
export interface DiagnosticHealthStatus {
  status: 'Healthy' | 'Warning' | 'Critical';
  message: string;
}

export interface DiagnosticServiceStatus {
  status: 'Healthy' | 'Warning' | 'Critical';
  running: number;
  total: number;
}

export interface LastDiagnosticInfo {
  timestamp: string;
  result: string;
}

export interface StorageDiskHealth {
  device: string;
  type: string;
  status: string;
  temp: string;
  /** Unknown: the drive gives no SMART verdict (smartctl missing, USB bridge, virtual disk). */
  health: 'Good' | 'Warning' | 'Critical' | 'Unknown';
}

export interface DiagnosticLog {
  id: string;
  time: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  component: string;
  message: string;
}

export interface DiagnosticReport {
  id: string;
  timestamp: string;
  type: string;
  status: 'Success' | 'Failed';
  size: string;
  url: string;
}

export interface ResourceUsageSparkline {
  cpu: number[];
  memory: number[];
  disk: number[];
  network: number[];
  currentCpu: number;
  currentMemory: number;
  totalMemory: number;
  currentDisk: number;
  totalDisk: number;
  networkRx: number;
  networkTx: number;
}

export interface DiagnosticsOverview {
  systemHealth: DiagnosticHealthStatus;
  hardwareStatus: DiagnosticHealthStatus;
  serviceStatus: DiagnosticServiceStatus;
  lastDiagnostic: LastDiagnosticInfo;
  
  systemInfo: {
    hostname: string;
    os: string;
    kernel: string;
    uptime: string;
    cpu: string;
    memory: string;
    loadAverage: string;
    rootFilesystem: string;
    dockerVersion: string;
    virtualization: string;
    raid: string;
  };

  resourceUsage: ResourceUsageSparkline;
  storageHealth: StorageDiskHealth[];
  logs: DiagnosticLog[];
  reports: DiagnosticReport[];
}
