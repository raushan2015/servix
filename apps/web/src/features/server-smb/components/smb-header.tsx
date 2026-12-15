// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmbSummary } from '@servix/types';
import { ArrowLeftRight, Plus } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Blue folder with a network mark (page icon). */
function SmbMark() {
  return (
    <svg viewBox="0 0 56 48" width="3.4rem" height="2.9rem" aria-hidden>
      <path d="M3 7a4 4 0 0 1 4-4h14l5 5h23a4 4 0 0 1 4 4v3H3z" fill="#1d7bea" />
      <rect x="3" y="11" width="50" height="34" rx="4" fill="#2f9bff" />
      <circle cx="28" cy="21" r="3.2" fill="#0b2a55" />
      <circle cx="20" cy="34" r="3.2" fill="#0b2a55" />
      <circle cx="36" cy="34" r="3.2" fill="#0b2a55" />
      <path d="M28 24v4m0 0h-8v3m8-3h8v3" stroke="#0b2a55" strokeWidth="2" fill="none" />
    </svg>
  );
}

/** Title, service state, connection/share counts and Create Share. */
export function SmbHeader({ summary: s, onCreate, onService }: { summary?: SmbSummary; onCreate: () => void; onService: () => void }) {
  const svc = s?.service;
  const state = !svc ? '…' : !svc.installed ? 'Not installed' : svc.running ? 'Running' : 'Stopped';
  const tone = svc?.running ? 'bg-green text-green' : svc?.installed ? 'bg-amber text-amber' : 'bg-red text-red';
  return (
    <div className="flex items-center gap-[0.9rem]">
      <SmbMark />
      <div className="mr-auto min-w-0">
        <h1 className="text-[1.95rem] leading-[2.2rem] font-bold text-white">{t('SMB Shares')}</h1>
        <p className="text-[0.86rem] lg:whitespace-nowrap text-ink">{t('Manage SMB/CIFS file shares for your server. Create, edit, and control access with full permissions.')}</p>
      </div>
      <button type="button" aria-label={t('SMB service settings')} onClick={onService} className="flex h-[4.2rem] w-[10.6rem] shrink-0 items-center gap-[0.8rem] rounded-card border border-line bg-panel px-[1rem] text-left hover:border-brand/60">
        <span className={`h-[0.75rem] w-[0.75rem] shrink-0 rounded-full ${tone.split(' ')[0]}`} />
        <span className="min-w-0 leading-[1.15rem]">
          <span className="block text-[0.92rem] font-semibold text-white">{t('SMB Service')}</span>
          <span className={`block text-[0.82rem] ${tone.split(' ')[1]}`}>{state}</span>
          <span className="block truncate text-[0.72rem] text-ink-2">{svc?.version ? t('Samba {version}', { version: svc.version }) : svc && !svc.installed ? t('Install to start sharing') : ''}</span>
        </span>
      </button>
      <div className="flex h-[4.2rem] items-center gap-[1rem] rounded-card border border-line bg-panel px-[1rem] whitespace-nowrap">
        <span className="leading-[1.1rem]">
          <span className="block text-[0.72rem] text-ink">{t('Active Connections')}</span>
          <span className="block text-[1.25rem] font-semibold text-white">{s?.connections ?? '—'}</span>
        </span>
        <ArrowLeftRight className="h-[0.9rem] w-[0.9rem] text-ink-2" />
        <span className="leading-[1.1rem]">
          <span className="block text-[0.72rem] text-ink">{t('Total Shares')}</span>
          <span className="block text-[1.25rem] font-semibold text-white">{s?.totalShares ?? '—'}</span>
        </span>
      </div>
      <button type="button" onClick={onCreate} disabled={!svc?.installed} className="flex h-[2.75rem] items-center gap-[0.55rem] rounded-[0.45rem] bg-brand-deep px-[1.3rem] text-[0.95rem] font-medium whitespace-nowrap text-white hover:bg-brand disabled:opacity-50">
        <Plus className="h-[1.1rem] w-[1.1rem]" /> {t('Create Share')}
      </button>
    </div>
  );
}
