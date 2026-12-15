// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FeedbackSent } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { ApiError } from '@/lib/api';

export interface FeedbackDraft {
  kind: string;
  subject: string;
  message: string;
  files: File[];
}

/** Feedback › Send: the text and the attachments in one request (multipart form data), emailed to Servix's support. */
export function useSendFeedback() {
  return useMutation({
    mutationFn: async (draft: FeedbackDraft) => {
      const form = new FormData();
      form.set('kind', draft.kind);
      form.set('subject', draft.subject);
      form.set('message', draft.message);
      for (const f of draft.files) form.append('files', f, f.name);
      // No content type by hand: the browser adds the one that names the boundary between the parts.
      const res = await fetch('/api/v1/feedback', { method: 'POST', credentials: 'include', body: form });
      const body = (await res.json().catch(() => undefined)) as (FeedbackSent & { detail?: string; code?: string; errors?: { fieldErrors?: Record<string, string[]> } }) | undefined;
      if (!res.ok) throw new ApiError(res.status, body?.detail ?? res.statusText, body?.code, body?.errors?.fieldErrors);
      return body as FeedbackSent;
    },
  });
}
