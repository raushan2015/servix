// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FeedbackStatus } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Whether feedback can be sent from this server (it needs a mail server) and how big its attachments may be. */
export const useFeedbackStatus = () => useQuery({ queryKey: qk.feedback, queryFn: () => api<FeedbackStatus>('/feedback') });
