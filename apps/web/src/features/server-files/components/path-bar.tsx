// Author: RAUSHAN KUMAR CHAUDHARY
import { ArrowLeft, ArrowRight, ChevronRight, Folder, RotateCw } from 'lucide-react';
import { t } from '@/lib/i18n';

/** Back / forward / refresh + clickable breadcrumb. */
export function PathBar({ path, canBack, canForward, onBack, onForward, onRefresh, onOpen }: { path: string; canBack: boolean; canForward: boolean; onBack: () => void; onForward: () => void; onRefresh: () => void; onOpen: (p: string) => void }) {
  const parts = path.split('/').filter(Boolean);
  const btn = 'flex h-[2rem] w-[2rem] items-center justify-center rounded-[0.35rem] border border-line-strong bg-panel text-ink hover:border-brand/60 disabled:opacity-40';
  return (
    <div className="flex items-center gap-[0.5rem]">
      <div className="flex overflow-hidden rounded-[0.35rem] border border-line-strong">
        <button type="button" aria-label={t('Back')} disabled={!canBack} onClick={onBack} className="flex h-[2rem] w-[2rem] items-center justify-center bg-panel text-ink disabled:opacity-40">
          <ArrowLeft className="h-[0.95rem] w-[0.95rem]" />
        </button>
        <button type="button" aria-label={t('Forward')} disabled={!canForward} onClick={onForward} className="flex h-[2rem] w-[2rem] items-center justify-center border-l border-line-strong bg-panel text-ink disabled:opacity-40">
          <ArrowRight className="h-[0.95rem] w-[0.95rem]" />
        </button>
      </div>
      <button type="button" aria-label={t('Refresh')} onClick={onRefresh} className={btn}>
        <RotateCw className="h-[0.95rem] w-[0.95rem]" />
      </button>
      <nav aria-label={t('Breadcrumb')} className="flex h-[2rem] items-center gap-[0.3rem] rounded-[0.35rem] border border-line-strong bg-panel px-[0.7rem] text-[0.78rem]">
        <button type="button" onClick={() => onOpen('/')} className="text-ink-2 hover:text-white">
          /
        </button>
        {parts.map((p, i) => {
          const to = `/${parts.slice(0, i + 1).join('/')}`;
          return (
            <span key={to} className="flex items-center gap-[0.3rem]">
              {i > 0 && <ChevronRight className="h-[0.8rem] w-[0.8rem] text-ink-2" />}
              <button type="button" onClick={() => onOpen(to)} className={`flex items-center gap-[0.35rem] ${i === parts.length - 1 ? 'text-white' : 'text-ink hover:text-white'}`}>
                <Folder className="h-[0.9rem] w-[0.9rem] fill-brand/30 text-brand-2" /> {p}
              </button>
            </span>
          );
        })}
      </nav>
    </div>
  );
}
