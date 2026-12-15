// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'qwen',
  name: 'Alibaba Qwen',
  kind: 'open_source',
  description: 'Official Apache-2.0 Qwen Code terminal agent powered by Qwen-Coder models.',
  subtitle: 'Qwen OAuth & Qwen-Coder',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 15,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://qwenlm.github.io/qwen-code-docs/',
  docs: 'https://github.com/QwenLM/qwen-code',
  popularity: 24,
  verified: '2026-12-03',
  subscription: {
    cli: 'qwen-code',
    plans: ['Qwen OAuth (free)', 'Coding Plan', 'API Key'],
    billing: 'Uses your Qwen OAuth allowance or configured API key.',
    policy: {
      status: 'allowed',
      summary: 'Official Apache-2.0 Qwen Code CLI signed in with your own account or API key.',
      source: 'https://github.com/QwenLM/qwen-code',
    },
  },
});
