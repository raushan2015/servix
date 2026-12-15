// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'amp',
  name: 'Amp',
  kind: 'commercial',
  description: 'Autonomous coding agent CLI by Amp / Sourcegraph with multi-model routing.',
  subtitle: 'Amp Free & Individual',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 10,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://ampcode.com',
  docs: 'https://ampcode.com/manual',
  popularity: 25,
  verified: '2026-12-03',
  subscription: {
    cli: 'amp',
    plans: ['Amp Free', 'Amp Individual', 'Enterprise'],
    billing: 'Counted against your Amp account credits or plan.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official Amp CLI signed in with your own Amp account.',
      source: 'https://ampcode.com/terms',
    },
  },
});
