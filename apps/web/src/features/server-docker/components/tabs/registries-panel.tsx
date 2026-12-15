// Author: RAUSHAN KUMAR CHAUDHARY
import type { RegistryItem } from '@servix/types';
import { CircleCheck, Globe, LogIn, LogOut, Plus } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Image registries and the server's sign-in to each. */
export function RegistriesPanel({ items, busy, onLogin, onLogout }: { items: RegistryItem[]; busy?: string; onLogin: (host?: string) => void; onLogout: (r: RegistryItem) => void }) {
  const btn = 'flex h-[1.9rem] items-center gap-[0.4rem] rounded-[0.35rem] border border-line-strong px-[0.7rem] text-[0.76rem] text-ink hover:border-brand/60 disabled:opacity-50';
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-[1rem] text-[0.82rem]">
      <div className="mb-[0.7rem] flex items-center gap-[0.6rem]">
        <p className="mr-auto min-w-0 flex-1 text-[0.78rem] text-ink-2">{t('Sign the server in to a registry to pull private images. Public images need no sign-in.')}</p>
        <button type="button" onClick={() => onLogin()} className="flex h-[1.9rem] items-center gap-[0.4rem] rounded-[0.35rem] bg-brand-deep px-[0.8rem] text-[0.76rem] font-medium whitespace-nowrap text-white hover:bg-brand">
          <Plus className="h-[0.85rem] w-[0.85rem]" /> {t('Add registry')}
        </button>
      </div>
      <ul className="space-y-[0.5rem]">
        {items.map((r) => (
          <li key={r.host} className="flex items-center gap-x-[0.7rem] gap-y-[0.4rem] rounded-[0.45rem] border border-line bg-panel-2/60 px-[0.8rem] py-[0.6rem]">
            <Globe className="h-[1rem] w-[1rem] shrink-0 text-brand-2" />
            <span className="min-w-0 flex-1 truncate text-white">{r.host}</span>
            {r.authenticated ? (
              <>
                <span className="flex items-center gap-[0.3rem] text-green">
                  <CircleCheck className="h-[0.9rem] w-[0.9rem]" /> {t('Signed in')}{r.username ? ` as ${r.username}` : ''}
                </span>
                <button type="button" disabled={busy === r.host} onClick={() => onLogout(r)} className={btn}>
                  <LogOut className="h-[0.8rem] w-[0.8rem]" /> {t('Sign out')}
                </button>
              </>
            ) : (
              <>
                <span className="text-ink-2">{t('Anonymous (public images)')}</span>
                <button type="button" onClick={() => onLogin(r.host)} className={btn}>
                  <LogIn className="h-[0.8rem] w-[0.8rem]" /> {t('Sign in')}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-[0.8rem] text-[0.76rem] text-muted">{t("Sign-ins are kept in the server's Docker login file (/root/.docker/config.json), so `docker pull` in a terminal uses them too. Passwords never come back to this page.")}</p>
    </div>
  );
}
