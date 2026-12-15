// Author: RAUSHAN KUMAR CHAUDHARY
import type { UpsDeviceConfig, UpsMeasurements, UpsStatus } from '@servix/types';
export type Variables = Record<string, string>;
export function number(v: Variables, key: string): number | null {
  const raw = v[key];
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}
export function status(v: Variables): UpsStatus {
  const flags = (v['ups.status'] ?? '').split(/\s+/);
  if (flags.includes('OB')) return flags.includes('LB') ? 'Low Battery' : 'On Battery';
  if (flags.includes('OL')) return 'Online';
  return flags.includes('OFF') || flags.includes('BYPASS') ? 'Standby' : 'Offline';
}
export function measurements(v: Variables): UpsMeasurements {
  const seconds = number(v, 'battery.runtime');
  const flags = (v['ups.status'] ?? '').split(/\s+/);
  return {
    batteryChargePercent: number(v, 'battery.charge'),
    estimatedRuntimeMinutes: seconds === null ? null : Math.round(seconds / 6) / 10,
    loadPercent: number(v, 'ups.load'),
    powerSource: flags.includes('OB')
      ? 'Battery Power'
      : flags.includes('OL')
        ? 'Utility Power'
        : 'Unknown',
    inputVoltage: number(v, 'input.voltage'),
    outputVoltage: number(v, 'output.voltage'),
    inputFrequency: number(v, 'input.frequency'),
    outputFrequency: number(v, 'output.frequency'),
    outputPowerWatts: number(v, 'ups.realpower'),
    apparentPowerVA: number(v, 'ups.power'),
    powerFactor: number(v, 'output.powerfactor'),
    temperatureCelsius: number(v, 'ups.temperature') ?? number(v, 'battery.temperature'),
  };
}
export function shutdownRequired(
  policy: Pick<
    UpsDeviceConfig,
    'shutdownEnabled' | 'shutdownBatteryThreshold' | 'shutdownRuntimeThreshold'
  >,
  v: Variables,
): boolean {
  const flags = (v['ups.status'] ?? '').split(/\s+/);
  if (!policy.shutdownEnabled || !flags.includes('OB')) return false;
  const charge = number(v, 'battery.charge');
  const runtime = number(v, 'battery.runtime');
  return (
    flags.includes('LB') ||
    (charge !== null && charge >= 0 && charge <= policy.shutdownBatteryThreshold) ||
    (runtime !== null && runtime >= 0 && runtime <= policy.shutdownRuntimeThreshold * 60)
  );
}

/** A continuous series of eligible samples is required; stale reads reset the delay. */
export class ShutdownCountdown {
  private starts = new Map<string, number>();
  private last = new Map<string, number>();
  update(
    id: string,
    eligible: boolean,
    now: number,
    delaySeconds: number,
    maxGapMs = Infinity,
  ): boolean {
    if (now - (this.last.get(id) ?? now) > maxGapMs) this.starts.delete(id);
    this.last.set(id, now);
    if (!eligible) {
      this.starts.delete(id);
      this.last.delete(id);
      return false;
    }
    if (!this.starts.has(id)) this.starts.set(id, now);
    return now - this.starts.get(id)! >= delaySeconds * 1000;
  }
  since(id: string) {
    const value = this.starts.get(id);
    return value == null ? null : new Date(value).toISOString();
  }
  clear() {
    this.starts.clear();
    this.last.clear();
  }
}
