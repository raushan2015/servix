// Author: RAUSHAN KUMAR CHAUDHARY
export type UpsStatus = 'Online' | 'On Battery' | 'Low Battery' | 'Standby' | 'Offline';
export interface UpsDeviceConfig {
  id: string;
  name: string;
  upsName: string;
  host: string;
  port: number;
  location: string;
  shutdownEnabled: boolean;
  shutdownBatteryThreshold: number;
  shutdownRuntimeThreshold: number;
  username: string;
  hasPassword: boolean;
}
export interface UpsSummary {
  totalDevices: number;
  onlineDevices: number;
  standbyDevices: number;
  onBattery: number;
  onUtility: number;
  totalLoadPercent: number | null;
  totalLoadWatts: number | null;
  totalCapacityWatts: number | null;
  estimatedRuntimeMinutes: number | null;
  activeAlertsCount: number;
  warningAlertsCount: number;
  criticalAlertsCount: number;
  serviceStatus: 'Running' | 'Stopped' | 'Degraded';
  serviceVersion: string;
}
export interface UpsDeviceSummary {
  id: string;
  name: string;
  manufacturer: string;
  model: string;
  connection: string;
  batteryPercent: number | null;
  runtimeMinutes: number | null;
  loadPercent: number | null;
  status: UpsStatus;
  error?: string;
  config: UpsDeviceConfig;
  saved: boolean;
  lastEvent: { description: string; timeAgo: string };
}
export interface UpsDeviceSpecs {
  manufacturer: string;
  model: string;
  serialNumber: string;
  firmware: string;
  topology: string;
  ratedCapacity: string;
  connection: string;
  driver: string;
  location: string;
  lastSeen: string;
}
export interface UpsMeasurements {
  batteryChargePercent: number | null;
  estimatedRuntimeMinutes: number | null;
  loadPercent: number | null;
  powerSource: 'Utility Power' | 'Battery Power' | 'Unknown';
  inputVoltage: number | null;
  outputVoltage: number | null;
  inputFrequency: number | null;
  outputFrequency: number | null;
  outputPowerWatts: number | null;
  apparentPowerVA: number | null;
  powerFactor: number | null;
  temperatureCelsius: number | null;
}
export interface UpsEvent {
  id: string;
  deviceId: string;
  title: string;
  description: string;
  timeAgo: string;
  timestamp: string;
  severity: 'info' | 'success' | 'warning' | 'critical';
}
export interface UpsChartPoint {
  time: string;
  batteryPercent: number | null;
  runtimeMinutes: number | null;
}
export interface UpsChartData {
  timeRange: string;
  history: UpsChartPoint[];
}
export interface UpsGlobalSettings {
  host: string;
  port: number;
  pollInterval: number;
  shutdownDelay: number;
}
export interface UpsDeviceDetail {
  id: string;
  name: string;
  status: UpsStatus;
  subtitle: string;
  specs: UpsDeviceSpecs;
  measurements: UpsMeasurements;
  charts: UpsChartData;
  config: UpsDeviceConfig;
  commands: string[];
  variables: Record<string, string>;
  shutdownPendingSince: string | null;
}
export interface UpsOverviewData {
  summary: UpsSummary;
  devices: UpsDeviceSummary[];
  selectedDevice: UpsDeviceDetail | null;
  recentEvents: UpsEvent[];
  currentMeasurements: UpsMeasurements | null;
  globalSettings: UpsGlobalSettings;
  connectionError: string | null;
  sampledAt: string;
}
export type UpsQuickActionType = 'command' | 'graceful_shutdown' | 'view_logs';
export interface UpsQuickActionPayload {
  action: UpsQuickActionType;
  deviceId: string;
  command?: string;
}
export interface UpsActionResult {
  success: boolean;
  message: string;
  output?: string;
  timestamp: string;
}
export interface UpsDiscoveredDevice {
  id: string;
  name: string;
  upsName: string;
  host: string;
  port: number;
}

export interface UpsUsbDevice {
  id: string;
  manufacturer: string;
  product: string;
  driver: string;
  port: string;
  vendorId: string;
  productId: string;
  serial: string;
  configuration: string;
}
export interface UpsDiscoveryResult {
  devices: UpsDiscoveredDevice[];
  usbDevices: UpsUsbDevice[];
  warnings: string[];
}
