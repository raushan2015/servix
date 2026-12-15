// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostBoard } from '@servix/types';
import { read, run } from '../fs-util.js';

const clean = (v: string | null) => (v && !/^(to be filled|default string|not specified|system product name|n\/a|none|0+)$/i.test(v) ? v : null);

/** "ISA bridge" (LPC) device name → chipset, e.g. "Intel Q170". */
async function chipset(): Promise<string | null> {
  const out = await run('lspci', ['-mm']);
  const line = (out ?? '').split('\n').find((l) => /"ISA bridge"/.test(l));
  if (!line) return null;
  const parts = [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1]!);
  const vendor = (parts[1] ?? '').replace(/ Corporation| Inc\.?|, Inc\.?| Technology/gi, '').replace(/Advanced Micro Devices.*$/i, 'AMD').trim();
  const device = (parts[2] ?? '').replace(/\s*(Chipset\s*)?(LPC|eSPI|ISA)[\w/ -]*Controller.*$/i, '').replace(/\s*\(.*\)$/, '').trim();
  return device ? `${vendor} ${device}`.trim() : null;
}

function maskUuid(u: string | null): string | null {
  if (!u) return null;
  const g = u.toLowerCase().split('-');
  return g.length === 5 ? `${g[0]}-****-****-****-${g[4]!.slice(-4)}` : null;
}

/** Board, BIOS and chipset from DMI/sysfs (and lspci); detected once at start. */
export async function collectBoard(): Promise<HostBoard> {
  const dmi = (k: string) => read(`/sys/class/dmi/id/${k}`).then(clean);
  const [boardVendor, boardName, sysVendor, product, biosVersion, biosDate, uuid, chip, dtModel] = await Promise.all([
    dmi('board_vendor'),
    dmi('board_name'),
    dmi('sys_vendor'),
    dmi('product_name'),
    dmi('bios_version'),
    dmi('bios_date'),
    dmi('product_uuid'),
    chipset(),
    read('/sys/firmware/devicetree/base/model'),
  ]);
  const date = biosDate && /^(\d{2})\/(\d{2})\/(\d{4})$/.test(biosDate) ? biosDate.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$1-$2') : biosDate;
  return {
    manufacturer: (boardVendor ?? sysVendor)?.replace(/ Inc\.?$|,? Ltd\.?$|COMPUTER INC\.?/i, '').trim() ?? (dtModel ? dtModel.split(' ')[0]! : null),
    model: boardName ?? dtModel?.replace(/\0/g, '') ?? null,
    product,
    biosVersion,
    biosDate: date,
    chipset: chip,
    uuid: maskUuid(uuid),
  };
}
