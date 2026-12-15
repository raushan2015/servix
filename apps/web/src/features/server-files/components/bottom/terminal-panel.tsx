// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SquareTerminal, X } from 'lucide-react';
import { CommandConsole } from '@/components/terminal/command-console';
import { useHostExec } from '../../api/actions/use-host-exec';
import { t } from '@/lib/i18n';

/** Terminal in the current folder (each line is one audited host command). */
export function TerminalPanel({ cwd, host, onClose }: { cwd: string; host: string; onClose?: () => void }) {
  const exec = useHostExec();
  const short = cwd.length > 34 ? `…${cwd.slice(-32)}` : cwd;
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel">
      <div className="flex h-[2rem] shrink-0 items-center gap-[0.4rem] border-b border-line px-[0.5rem]">
        <span className="flex h-full items-center gap-[0.4rem] bg-brand/15 px-[0.6rem] text-[0.74rem] text-white shadow-[inset_0_-2px_0_#2f84fc]">
          <SquareTerminal className="h-[0.8rem] w-[0.8rem]" /> {t('Terminal')}
          {onClose && (
            <button type="button" aria-label={t('Close terminal')} onClick={onClose} className="text-ink-2 hover:text-white">
              <X className="h-[0.75rem] w-[0.75rem]" />
            </button>
          )}
        </span>
      </div>
      <CommandConsole
        key={cwd}
        className="m-[0.4rem] min-h-0 flex-1"
        prompt={`root@${host}:${short}#`}
        run={(command) => exec.mutateAsync({ command, cwd })}
        placeholder={t('Runs as root on the server, in this folder (60 s limit, no interactive programs). Every command is recorded in the audit log.')}
      />
    </section>
  );
}
