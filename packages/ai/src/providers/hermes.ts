// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/** Hermes Agent — Nous Research's open agent; works with the workspace's connected providers or the member's own sign-in inside it. */
export default defineProvider({
  key: 'hermes',
  name: 'Hermes Agent',
  kind: 'aggregator',
  description:
    'Run agents through the open Hermes Agent by Nous Research: its own tool loop with terminal, files, code execution, web and skills. It works with the providers connected here, or you sign in inside Hermes to the one you already have — Nous Portal, a ChatGPT, Claude or GitHub Copilot plan, or an API key for OpenRouter, NVIDIA NIM, DeepSeek and thirty more.',
  subtitle: 'Hermes Agent · any provider',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 300,
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://hermes-agent.nousresearch.com',
  docs: 'https://hermes-agent.nousresearch.com/docs',
  // Which models there are depends on the provider: a connected one's own list, or what the member chose with `hermes model`.
  models: [],
  popularity: 20,
  verified: '2026-10-10',
  subscription: {
    cli: 'hermes',
    plans: ['Any provider Hermes can sign in to'],
    billing: 'Counted by the provider the run uses: a provider connected here (its API key), or the one you signed in to inside Hermes.',
    policy: {
      // Hermes itself is open (MIT); whether a plan may be used through it is that plan's own terms.
      status: 'allowed-with-conditions',
      summary: 'Runs the open Hermes Agent. Using a subscription plan through Hermes falls under that plan’s terms — check them for the provider you choose.',
      source: 'https://hermes-agent.nousresearch.com/docs',
    },
  },
});
