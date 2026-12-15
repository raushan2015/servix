// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { CircleArrowUp } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { useUpdate } from '../api/queries';
import { UpdateDialog } from './update-dialog';

/** The top bar's Update button: there only while GitHub Releases has a newer version than the one running. */
export function UpdateButton() {
  const { data } = useUpdate();
  const [open, setOpen] = useState(false);
  if (!data?.available && !open) return null;
  return (
    <>
      {data?.available && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title={t('Version {version} is available', { version: data.latest ?? '' })}
          className="ml-[1.4rem] flex h-[1.9rem] shrink-0 items-center gap-[0.4rem] rounded-[0.4rem] border border-amber/40 bg-amber/15 px-[0.7rem] text-[0.72rem] font-semibold tracking-wide text-amber uppercase hover:bg-amber/25 max-lg:mr-[0.9rem] max-lg:ml-0"
        >
          <CircleArrowUp className="h-[0.95rem] w-[0.95rem]" strokeWidth={2} />
          {t('Update')}
        </button>
      )}
      {open && <UpdateDialog onClose={() => setOpen(false)} />}
    </>
  );
}
