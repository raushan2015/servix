// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { setRequestDictionary } from '@/lib/i18n';
import { LanguageProvider } from '@/lib/i18n/context';
import { loadDictionary, requestLanguage } from '@/lib/i18n/server';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'SERVIX by TECHSHAN', template: '%s · Servix' },
  description: 'Manage your server from the browser — with Servix.',
};

export const viewport: Viewport = { themeColor: '#020b18', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The language is the browser's choice (a cookie), so the page arrives in it — no English first.
  const language = await requestLanguage();
  const dictionary = await loadDictionary(language);
  setRequestDictionary(dictionary);
  return (
    <html lang={language} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <LanguageProvider language={language} dictionary={dictionary}>
          <Providers>{children}</Providers>
        </LanguageProvider>
      </body>
    </html>
  );
}
