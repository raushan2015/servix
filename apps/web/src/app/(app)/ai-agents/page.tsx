// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import { AiAgentsView } from '@/features/ai-agents/ai-agents-view';

export const metadata: Metadata = { title: 'AI Agents' };

/** Asking the server about each agent takes seconds, so the page opens at once and the list fills in. */
export default function AiAgentsPage() {
  return <AiAgentsView />;
}
