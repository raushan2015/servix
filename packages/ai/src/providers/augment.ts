// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'augment',
  name: 'Augment Code',
  kind: 'commercial',
  description: 'Auggie CLI coding agent backed by Augment Code context engine and plans.',
  subtitle: 'Augment Indie, Standard, Max',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 8,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://www.augmentcode.com',
  docs: 'https://docs.augmentcode.com/cli/overview',
  popularity: 29,
  verified: '2026-12-03',
  subscription: {
    cli: 'auggie',
    plans: ['Indie', 'Standard', 'Max', 'Enterprise'],
    billing: 'Draws credits from your Augment Code plan.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official Auggie CLI signed in with your own Augment account.',
      source: 'https://www.augmentcode.com/terms-of-service',
    },
  },
});
