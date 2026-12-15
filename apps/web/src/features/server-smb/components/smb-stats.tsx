// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbSummary } from '@servix/types';
import { ArrowDown, ArrowUp, Clock3, Database, Folder, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { bytes, pct, speed, uptime } from '../smb-format';
import { t } from '@/lib/i18n';

function Tile({ icon, tone, label, value, sub }: { icon: ReactNode; tone: string; label: string; value: ReactNode; sub: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-[0.9rem] rounded-card border border-line bg-panel px-[0.9rem]">
      <span className={`flex h-[3rem] w-[3rem] shrink-0 items-center justify-center rounded-[0.55rem] ${tone}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[0.8rem] text-ink">{label}</p>
        <div className="text-[1.3rem] leading-[1.7rem] font-semibold text-white">{value}</div>
        <div className="truncate text-[0.76rem]">{sub}</div>
      </div>
    </div>
  );
}

const icon = 'h-[1.55rem] w-[1.55rem]';

/** Six totals across the top of the SMB page. */
export function SmbStats({ s }: { s?: SmbSummary }) {
  const used = s ? pct(s.totalSizeBytes, s.capacityBytes) : 0;
  return (
    <div className="flex h-[5.5rem] gap-[0.75rem]">
      <Tile icon={<Folder className={`${icon} fill-white text-white`} />} tone="bg-[#1c5fd6]" label={t('Total Shares')} value={s?.totalShares ?? '—'} sub={<span className="text-green">{s ? t('{activeShares} active • {disabledShares} disabled', { activeShares: s.activeShares, disabledShares: s.disabledShares }) : ''}</span>} />
      <Tile
        icon={<Database className={`${icon} text-[#7cc4ff]`} />}
        tone="bg-[#123a70]"
        label={t('Total Storage')}
        value={s ? bytes(s.totalSizeBytes) : '—'}
        sub={
          s ? (
            <>
              <span className="text-ink">
                {t('of {v1} ({used}%)', { v1: bytes(s.capacityBytes), used })}
              </span>
              <span className="mt-[0.25rem] block h-[0.35rem] w-full max-w-[8.5rem] rounded-full bg-[#1d2f4a]">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${used}%` }} />
              </span>
            </>
          ) : (
            ''
          )
        }
      />
      <Tile icon={<User className={`${icon} fill-white text-white`} />} tone="bg-[#1c5fd6]" label={t('Active Connections')} value={s?.connections ?? '—'} sub={<span className="text-link">{s ? t('From {devices} device{v2}', { devices: s.devices, v2: s.devices === 1 ? '' : 's' }) : ''}</span>} />
      <Tile icon={<ArrowDown className={`${icon} text-white`} strokeWidth={3} />} tone="bg-[#0f7a3c]" label={t('Read Speed')} value={s ? speed(s.readBps) : '—'} sub={<span className="text-ink">{t('Current throughput')}</span>} />
      <Tile icon={<ArrowUp className={`${icon} text-white`} strokeWidth={3} />} tone="bg-[#c7700f]" label={t('Write Speed')} value={s ? speed(s.writeBps) : '—'} sub={<span className="text-ink">{t('Current throughput')}</span>} />
      <Tile icon={<Clock3 className={`${icon} text-white`} />} tone="bg-[#0f7a3c]" label={t('Uptime')} value={s ? uptime(s.service.uptimeSec) : '—'} sub={<span className="text-ink">{s?.service.running ? t('Service running') : s?.service.installed ? t('Service stopped') : t('Not installed')}</span>} />
    </div>
  );
}
