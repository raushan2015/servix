// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { CircleCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextArea, TextInput, firstErrors } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { t } from '@/lib/i18n';
import { useSendFeedback } from '../api/actions/use-send-feedback';
import { useFeedbackStatus } from '../api/queries';
import { FEEDBACK_KINDS } from '../feedback-kinds';
import { FeedbackAttachments } from './feedback-attachments';
import { FeedbackMailReminder } from './feedback-mail-reminder';

/** Feedback: report a problem, ask for a feature or a question — an email to Servix's support, with attachments. */
export function FeedbackDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const status = useFeedbackStatus();
  const send = useSendFeedback();
  const [kind, setKind] = useState('problem');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const s = status.data;
  const errors = firstErrors(send.error instanceof ApiError ? send.error.fieldErrors : undefined);
  const tooMuch = !!s && (files.reduce((sum, f) => sum + f.size, 0) > s.maxAttachmentBytes || files.length > s.maxFiles);

  function submit(e: FormEvent) {
    e.preventDefault();
    send.mutate({ kind, subject, message, files });
  }

  const cancel = (
    <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
      {send.isSuccess || (s && !s.emailConfigured) ? t('Close') : t('Cancel')}
    </Button>
  );
  return (
    <Dialog
      title={t('Feedback')}
      subtitle={t('Report a problem, ask for a feature or ask a question.')}
      width="36rem"
      onClose={onClose}
      footer={
        send.isSuccess || !s?.emailConfigured ? (
          cancel
        ) : (
          <>
            {cancel}
            <button type="submit" form="feedback" disabled={send.isPending || tooMuch} className="h-[2.3rem] rounded-[0.45rem] bg-brand-deep px-[1.2rem] text-[0.85rem] font-medium text-white hover:bg-brand disabled:opacity-50">
              {send.isPending ? t('Sending…') : t('Send feedback')}
            </button>
          </>
        )
      }
    >
      {!s ? (
        <p className="py-[1rem] text-[0.85rem] text-muted">{status.isError ? t('Feedback could not be opened. Try again in a moment.') : t('Loading…')}</p>
      ) : send.isSuccess ? (
        <div className="flex items-start gap-[0.8rem] py-[0.6rem]">
          <CircleCheck className="mt-[0.1rem] h-[1.4rem] w-[1.4rem] shrink-0 text-green" />
          <div>
            <p className="text-[0.95rem] font-semibold text-white">{t('Thank you — your feedback was sent')}</p>
            <p className="mt-[0.3rem] text-[0.82rem] text-ink-2">{t('It went to {to}. The answer comes to {email}.', { to: send.data.sentTo, email })}</p>
          </div>
        </div>
      ) : !s.emailConfigured ? (
        <FeedbackMailReminder onLeave={onClose} />
      ) : (
        <form id="feedback" onSubmit={submit} className="space-y-[0.9rem]">
          <Field label={t('What is it about?')}>
            <SelectInput value={kind} onChange={(e) => setKind(e.target.value)}>
              {FEEDBACK_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Field label={t('Subject')} required error={errors.subject}>
            <TextInput data-autofocus value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} required invalid={!!errors.subject} placeholder={t('A short summary')} />
          </Field>
          <Field label={t('Message')} required error={errors.message}>
            <TextArea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={10000} required invalid={!!errors.message} className="min-h-[9rem]" placeholder={t('What happened, what you expected, and the steps that lead to it.')} />
          </Field>
          <FeedbackAttachments files={files} onChange={setFiles} maxBytes={s.maxAttachmentBytes} maxFiles={s.maxFiles} />
          <p className="text-[0.72rem] text-muted">{t('Sent by email to {to} with your name, your email address ({email}), the name of your workspace and the version of Servix, so we can answer you.', { to: s.to, email })}</p>
          {send.isError && !Object.keys(errors).length && (
            <p role="alert" className="rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.7rem] py-[0.45rem] text-[0.8rem] text-red">
              {send.error.message}
            </p>
          )}
        </form>
      )}
    </Dialog>
  );
}
