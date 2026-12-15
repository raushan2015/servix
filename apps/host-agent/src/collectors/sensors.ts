// Author: RAUSHAN KUMAR CHAUDHARY
import { list, read, readNum } from '../fs-util.js';

export interface Sensor {
  chip: string;
  label: string;
  value: number;
}

/** All hwmon temperatures (°C) and fan speeds (RPM) the kernel exposes. */
export async function readSensors(): Promise<{ temps: Sensor[]; fans: Sensor[] }> {
  const temps: Sensor[] = [];
  const fans: Sensor[] = [];
  for (const h of await list('/sys/class/hwmon')) {
    const dir = `/sys/class/hwmon/${h}`;
    const chip = (await read(`${dir}/name`)) ?? h;
    for (const f of await list(dir)) {
      const m = /^(temp|fan)(\d+)_input$/.exec(f);
      if (!m) continue;
      const raw = await readNum(`${dir}/${f}`);
      if (raw == null) continue;
      const label = (await read(`${dir}/${m[1]}${m[2]}_label`)) ?? `${m[1]}${m[2]}`;
      if (m[1] === 'temp') {
        const c = raw / 1000;
        if (c > -20 && c < 150) temps.push({ chip, label, value: Math.round(c) });
      } else fans.push({ chip, label, value: raw });
    }
  }
  return { temps, fans };
}

const CPU_CHIPS = /^(coretemp|k10temp|zenpower|cpu_thermal|cpu-thermal|soc_thermal)$/;
const BOARD_CHIPS = /^(nct\d+|it\d+|f71\d+|w83\d+|asus|dell_smm|thinkpad|acpitz|pch_.+)$/;

export function cpuTemperature(temps: Sensor[]): number | null {
  const cpu = temps.filter((t) => CPU_CHIPS.test(t.chip));
  const pkg = cpu.find((t) => /package|tctl|tdie/i.test(t.label));
  if (pkg) return pkg.value;
  return cpu.length ? Math.max(...cpu.map((t) => t.value)) : null;
}

/** Motherboard/system temperature: Super-I/O chips first, then the PCH, then ACPI. */
export function boardTemperature(temps: Sensor[]): number | null {
  const board = temps.filter((t) => BOARD_CHIPS.test(t.chip));
  const rank = (t: Sensor) => (/^(nct|it|f71|w83|asus)/.test(t.chip) ? 0 : /^pch_/.test(t.chip) ? 1 : /dell_smm|thinkpad/.test(t.chip) ? 2 : 3);
  return board.sort((a, b) => rank(a) - rank(b))[0]?.value ?? null;
}
