// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmartAttribute, SmartReport } from '@servix/types';
import { hostCmd } from '../host-cmd.js';

const TTL_MS = 5 * 60_000;
const cache = new Map<string, { at: number; report: SmartReport }>();

const EMPTY = (reason: string): SmartReport => ({
  available: false,
  reason,
  passed: null,
  temperatureC: null,
  powerOnHours: null,
  powerCycles: null,
  reallocatedSectors: null,
  pendingSectors: null,
  uncorrectableSectors: null,
  percentageUsed: null,
  firmware: null,
  rotationRpm: null,
  formFactor: null,
  attributes: [],
});

interface SmartJson {
  smartctl?: { messages?: { string: string; severity: string }[] };
  smart_support?: { available?: boolean; enabled?: boolean };
  smart_status?: { passed?: boolean };
  temperature?: { current?: number };
  power_on_time?: { hours?: number };
  power_cycle_count?: number;
  firmware_version?: string;
  rotation_rate?: number;
  form_factor?: { name?: string };
  ata_smart_attributes?: { table?: { id: number; name: string; value?: number; worst?: number; thresh?: number; raw?: { value?: number; string?: string } }[] };
  nvme_smart_health_information_log?: { percentage_used?: number; media_errors?: number; unsafe_shutdowns?: number; power_on_hours?: number; power_cycles?: number };
}

/** Raw count of the first attribute present, in the order given. */
const rawOf = (t: SmartAttribute[], ...ids: number[]) => {
  const a = ids.map((id) => t.find((x) => x.id === id)).find(Boolean);
  if (!a) return null;
  const n = Number.parseInt(a.raw, 10);
  return Number.isFinite(n) ? n : null;
};

/** Full SMART report of a disk (smartctl JSON), cached for 5 minutes. */
export async function smartReport(block: string, fresh = false): Promise<SmartReport> {
  const hit = cache.get(block);
  if (hit && !fresh && Date.now() - hit.at < TTL_MS) return hit.report;
  const r = await hostCmd(['smartctl', '-j', '-a', `/dev/${block}`], 20_000);
  let j: SmartJson;
  try {
    j = JSON.parse(r.out) as SmartJson;
  } catch {
    const report = EMPTY(r.code === null && /ENOENT|not found/i.test(r.err) ? 'smartctl is not installed on the server' : 'SMART data is not available for this drive');
    cache.set(block, { at: Date.now(), report });
    return report;
  }
  if (j.smart_support?.available === false || (!j.smart_status && !j.nvme_smart_health_information_log)) {
    const why = j.smartctl?.messages?.find((m) => m.severity === 'error')?.string;
    const report = EMPTY(why ? `SMART is not available: ${why}` : 'SMART is not available for this drive (USB bridge or virtual disk)');
    cache.set(block, { at: Date.now(), report });
    return report;
  }
  const attributes: SmartAttribute[] = (j.ata_smart_attributes?.table ?? []).map((a) => ({
    id: a.id,
    name: a.name.replace(/_/g, ' '),
    value: a.value ?? null,
    worst: a.worst ?? null,
    threshold: a.thresh ?? null,
    raw: a.raw?.string ?? String(a.raw?.value ?? ''),
  }));
  const nvme = j.nvme_smart_health_information_log;
  // SSD wear: NVMe reports it; SATA SSDs use "Percent_Lifetime_Remain" (202/231) or "Wear_Leveling_Count" (177).
  const lifeRemain = [231, 202, 169].map((id) => attributes.find((a) => a.id === id)).find(Boolean);
  const wear = attributes.find((a) => a.id === 177);
  const percentageUsed = nvme?.percentage_used ?? (lifeRemain?.value != null ? 100 - lifeRemain.value : wear?.value != null ? 100 - wear.value : null);
  const report: SmartReport = {
    available: true,
    reason: null,
    passed: j.smart_status?.passed ?? null,
    temperatureC: j.temperature?.current ?? null,
    powerOnHours: j.power_on_time?.hours ?? nvme?.power_on_hours ?? null,
    powerCycles: j.power_cycle_count ?? nvme?.power_cycles ?? null,
    reallocatedSectors: rawOf(attributes, 5),
    pendingSectors: rawOf(attributes, 197),
    uncorrectableSectors: rawOf(attributes, 198, 187) ?? nvme?.media_errors ?? null,
    percentageUsed: percentageUsed == null ? null : Math.max(0, Math.min(100, percentageUsed)),
    firmware: j.firmware_version ?? null,
    rotationRpm: j.rotation_rate ?? null,
    formFactor: j.form_factor?.name ?? null,
    attributes,
  };
  cache.set(block, { at: Date.now(), report });
  return report;
}

export const forgetSmart = (block?: string) => (block ? cache.delete(block) : cache.clear());
