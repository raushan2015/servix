// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

/** What a feedback message is about — the values the API takes, with the words shown for them. */
export const FEEDBACK_KINDS = [
  { value: 'problem', get label() { return t('Report a problem'); } },
  { value: 'feature', get label() { return t('Ask for a feature'); } },
  { value: 'question', get label() { return t('Ask a question'); } },
  { value: 'other', get label() { return t('Something else'); } },
];
