// Author: RAUSHAN KUMAR CHAUDHARY
export interface NtpServerStat {
  id: number;
  address: string;
  status: 'Online' | 'Offline' | 'Unknown';
  stratum: number;
  lastResponse: string;
  offset: string;
}

export interface TimeSyncLog {
  time: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  message: string;
}

export interface TimeSyncOverview {
  systemTime: string; // "Sep 22, 2026 10:24:36"
  timezoneFull: string; // "Japan Standard Time (JST, UTC+09:00)"
  timezoneShort: string; // "Asia/Tokyo (JST)"
  utcOffset: string; // "UTC+09:00"
  dateFull: string; // "Tue, September 22, 2026"
  
  ntpStatus: 'Synchronized' | 'Not Synchronized' | 'Active' | 'Inactive';
  lastSync: string; // "1 minute ago"
  nextSync: string; // "in 9 minutes"
  
  timeOffset: string; // "+0.002 ms"
  offsetStatus: string; // "Within acceptable range"
  
  config: {
    enabled: boolean;
    servers: string[];
    /** Servers the daemon uses when none are configured (distro defaults). */
    defaults: string[];
    syncInterval: string;
    /** Path of the NTP daemon's config on this host, when known. */
    configPath: string | null;
  };
  
  ntpServers: NtpServerStat[];
  logs: TimeSyncLog[];
  
  details: {
    rtcTime: string;
    ntpService: string;
    ntpServiceActive: boolean;
    uptime: string;
  };
}
