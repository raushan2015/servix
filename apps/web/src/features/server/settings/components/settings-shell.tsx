// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { SettingsNav } from './settings-nav';

/** Header on top; the Settings list on the left and the page body on the right. */
export function SettingsShell({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      {header}
      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] gap-[0.8rem]">
        <SettingsNav />
        <div className="flex min-h-0 min-w-0 flex-col">{children}</div>
      </div>
    </section>
  );
}
