// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatCommandPolicy } from '@servix/types';
import { t } from '@/lib/i18n';

/** The two answers to "how much may the assistant do without asking?": it asks before every change, or — Sandbox Mode — it does not ask. */
export const POLICIES: { id: ChatCommandPolicy; label: string; short: string; about: string }[] = [
  {
    id: 'ask_changes',
    get label() { return t('Ask before every change'); },
    get short() { return t('Asks before changes'); },
    get about() { return t('Commands that only look at the server run at once. Everything that changes something waits for your yes.'); },
  },
  {
    id: 'never_ask',
    get label() { return t('Sandbox Mode'); },
    get short() { return t('Sandbox Mode'); },
    get about() { return t('Root mode: the assistant reads, writes and runs anything on the server at once, with nobody asked first. Fast, and nothing stands between a mistake of the AI and your server.'); },
  },
];
