// Author: RAUSHAN KUMAR CHAUDHARY
export interface MonitoringStatCard {
  label: string;
  value: string;
  subtext: string;
  progress?: { current: number; total: number };
}

export interface MonitoredService {
  id: string;
  name: string;
  status: 'Running' | 'Stopped' | 'Error' | 'Warning';
  responseTime: string;
  uptime: string;
  lastChecked: string;
}

export interface RecentAlert {
  id: string;
  title: string;
  description: string;
  time: string;
  severity: 'Critical' | 'Warning' | 'Info' | 'Success';
}

export interface NotificationChannel {
  id: string;
  channel: 'Email' | 'Slack' | 'Discord' | 'Telegram' | 'Push (Web)';
  status: 'Enabled' | 'Disabled';
  details: string;
}

export interface AlertRule {
  id: string;
  ruleName: string;
  metric: string;
  condition: string;
  threshold: string;
  duration: string;
  active: boolean;
}

export interface MonitoringOverviewData {
  summary: {
    health: MonitoringStatCard;
    cpu: MonitoringStatCard;
    memory: MonitoringStatCard;
    disk: MonitoringStatCard;
    network: MonitoringStatCard;
    services: MonitoringStatCard;
    containers: MonitoringStatCard;
    vms: MonitoringStatCard;
  };
  charts: {
    resourceUsage: { time: string; cpu: number; memory: number; disk: number }[];
    networkTraffic: { time: string; download: number; upload: number }[];
  };
  services: MonitoredService[];
  recentAlerts: RecentAlert[];
  alertSummary: {
    critical: number;
    warning: number;
    info: number;
    success: number;
  };
  notificationChannels: NotificationChannel[];
  alertRules: AlertRule[];
}
