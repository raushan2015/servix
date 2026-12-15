// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { StepUpPrompt } from '@/components/security/step-up-prompt';
import { RemoteConfirmPrompt } from '@/components/security/remote-confirm-prompt';
// Side effect: dates print in the user's time zone, the same as on the server.
import '@/lib/app-time-zone';
import { AppFooter } from './app-footer';
import { ActiveServerProvider } from '@/features/connect/active-server-context';
import { RemoteRouteGate } from '@/features/connect/components/remote-route-gate';
import { pageShellConfig } from './page-config';
import { Sidebar } from './sidebar';
import { StretchPanels } from './stretch-panels';
import { TopBar } from './top-bar';
import type { ShellData } from './types';
import { useMe } from '@/features/profile/api/queries';
import { chooseLanguage, chosenLanguage, hasChosenLanguage, isLanguage, t } from '@/lib/i18n';

/**
 * Desktop shell = one viewport-high grid (docs/adr/0002): top bar, body, footer.
 * The body grid is [sidebar | main | right rail(auto)] × [main row | bottom band(auto)].
 * Pages place their own regions, e.g.:
 *   main content      lg:col-start-2 lg:row-start-1   (lg:col-span-2 when the page has no rail)
 *   right rail        lg:col-start-3 lg:row-span-2
 *   bottom band       lg:col-span-2 lg:row-start-2    (under sidebar + main; lg:col-span-3 = full width)
 *
 * Below 1024px (phones, tablets) the page is one scrolling column: the top bar
 * stays on top, the regions follow one another, and the sidebar is a drawer
 * opened from the menu button (it also carries the top bar's links and search).
 */
export function AppShell({ data, children }: { data: ShellData; children: ReactNode }) {
  const pathname = usePathname();
  const config = pageShellConfig(pathname);
  const [menu, setMenu] = useState(false);
  // The language is saved in the profile, else the organization's default: a browser that has not chosen one yet
  // (a new device) follows it.
  const me = useMe().data;
  const language = me?.user.language ?? me?.organization.language;
  useEffect(() => {
    if (isLanguage(language) && !hasChosenLanguage() && language !== chosenLanguage()) chooseLanguage(language);
  }, [language]);
  // A link in the drawer was followed: close it.
  useEffect(() => setMenu(false), [pathname]);

  return (
    <ActiveServerProvider>
      <div
        className={
          'flex min-h-dvh flex-col lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)] lg:overflow-hidden ' +
          (config.footer ? 'lg:grid-rows-[3.625rem_minmax(0,1fr)_2rem]' : 'lg:grid-rows-[3.625rem_minmax(0,1fr)]')
        }
      >
        <TopBar config={config} user={data.user} serverAccess={data.serverAccess} areas={data.areas} ai={data.serverManage} settings={data.settingsAccess} menuOpen={menu} onMenu={() => setMenu((m) => !m)} />
        <main
          className={
            'min-w-0 flex-1 max-lg:space-y-[0.75rem] max-lg:px-[0.75rem] max-lg:pt-[0.75rem] max-lg:pb-[1.5rem] lg:grid lg:min-h-0 lg:grid-cols-[12.25rem_minmax(0,1fr)_auto] lg:grid-rows-[minmax(0,1fr)_auto] ' +
            (config.bleed ? 'lg:gap-x-[0.5rem] lg:gap-y-[0.75rem] lg:pb-[1.8rem]' : 'lg:gap-x-[0.875rem] lg:gap-y-[0.6rem] lg:pt-[0.25rem] lg:pr-[0.8rem] lg:pb-[0.6rem]')
          }
        >
          {menu && <button type="button" aria-label={t('Close menu')} onClick={() => setMenu(false)} className="fixed inset-x-0 top-[3.5rem] bottom-0 z-40 bg-[#020b18]/70 backdrop-blur-[2px] lg:hidden" />}
          <Sidebar
            open={menu}
            topNav={config.topNav}
            search={config.search}
            pathname={pathname}
            serverAccess={data.serverAccess}
            serverManage={data.serverManage}
            areas={data.areas}
            settingsAccess={data.settingsAccess}
            slot={config.sidebar}
            className={config.bottomBand ? 'lg:col-start-1 lg:row-start-1' : 'lg:col-start-1 lg:row-span-2 lg:row-start-1'}
          />
          <RemoteRouteGate>{children}</RemoteRouteGate>
        </main>
        {config.footer && <AppFooter status={config.footerStatus} />}
        <StepUpPrompt />
        <RemoteConfirmPrompt />
        <StretchPanels />
      </div>
    </ActiveServerProvider>
  );
}
