// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/** Pi — an open coding agent; the member signs in to a provider of their choice inside it. */
export default defineProvider({
  key: 'pi',
  name: 'Pi',
  kind: 'aggregator',
  description:
    'Run agents through the open Pi coding agent. You sign in inside Pi to the provider you already have — a ChatGPT, Claude or GitHub Copilot plan, or an API key for NVIDIA NIM, OpenRouter, DeepSeek and thirty more — and choose the model as provider/model.',
  subtitle: 'Pi coding agent · your own sign-in',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 300,
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://pi.dev',
  docs: 'https://pi.dev/docs',
  // Which models there are depends on the provider signed in to: the list is read from Pi itself (cli-tools/pi.ts chatModels).
  models: [],
  popularity: 21,
  verified: '2026-10-09',
  subscription: {
    cli: 'pi',
    plans: ['Any provider Pi can sign in to'],
    billing: 'Counted by the provider you signed in to inside Pi: your plan there, or your API key.',
    policy: {
      // Pi itself is open; whether a plan may be used through it is that plan's own terms.
      status: 'allowed-with-conditions',
      summary: 'Runs the Pi coding agent with your own sign-in. Using a subscription plan through Pi falls under that plan’s terms — check them for the provider you choose.',
      source: 'https://pi.dev',
    },
  },
});
