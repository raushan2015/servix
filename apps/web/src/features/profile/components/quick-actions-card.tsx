// Author: RAUSHAN KUMAR CHAUDHARY
import { Code2, Download, KeyRound, ShieldCheck, type LucideIcon } from 'lucide-react';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

export type ProfileQuickAction = 'password' | '2fa' | 'api' | 'export';

const ACTIONS: { id: ProfileQuickAction; icon: LucideIcon; title: string; sub: string; tone: string }[] = [
  { id: 'password', icon: KeyRound, get title() { return t('Change Password'); }, get sub() { return t('Update your account password'); }, tone: 'text-ink-2 bg-[#0d2a4f]' },
  { id: '2fa', icon: ShieldCheck, get title() { return t('Enable 2FA'); }, get sub() { return t('Add an extra layer of security'); }, tone: 'text-green bg-green/10' },
  { id: 'api', icon: Code2, get title() { return t('Manage API Keys'); }, get sub() { return t('Create and manage API keys'); }, tone: 'text-ink-2 bg-[#0d2a4f]' },
  { id: 'export', icon: Download, get title() { return t('Download My Data'); }, get sub() { return t('Export your personal data'); }, tone: 'text-ink-2 bg-[#0d2a4f]' },
];

export function QuickActionsCard({ onAction, exporting, className }: { onAction: (a: ProfileQuickAction) => void; exporting: boolean; className?: string }) {
  return (
    <ProfileCard title={t('Quick Actions')} className={className}>
      <div className="mt-[0.75rem] grid flex-1 grid-cols-2 lg:grid-rows-2 gap-x-[0.7rem] gap-y-[0.55rem]">
        {ACTIONS.map(({ id, icon: Icon, title, sub, tone }) => (
          <button
            key={id}
            type="button"
            onClick={() => onAction(id)}
            disabled={id === 'export' && exporting}
            className="flex items-center gap-[0.9rem] rounded-[0.45rem] border border-line-strong bg-[#08203c]/60 px-[0.7rem] text-left hover:border-brand/60 hover:bg-[#0b2748] disabled:opacity-60"
          >
            <span className={`flex h-[2.6rem] w-[2.6rem] shrink-0 items-center justify-center rounded-[0.4rem] ${tone}`}>
              <Icon className="h-[1.25rem] w-[1.25rem]" strokeWidth={1.7} />
            </span>
            <span className="min-w-0">
              <span className="block text-[0.88rem] font-medium text-link">{id === 'export' && exporting ? t('Preparing…') : title}</span>
              <span className="block truncate text-[0.74rem] text-ink-2">{sub}</span>
            </span>
          </button>
        ))}
      </div>
    </ProfileCard>
  );
}
