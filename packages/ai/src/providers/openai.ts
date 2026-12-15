// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/**
 * OpenAI — API + subscription via Codex CLI.
 * Models and prices: developers.openai.com/api/docs/models and /api/docs/pricing (standard tier).
 */
export default defineProvider({
  key: 'openai',
  name: 'OpenAI',
  kind: 'commercial',
  description:
    'GPT-6 Astra, Sol and Luna with 1M context, plus image, realtime voice and embeddings.',
  subtitle: 'GPT-6, Image, Realtime, Embeddings',
  capabilities: ['Chat', 'Reasoning', 'Vision'],
  modelCount: 60,
  models: [
    { id: 'gpt-6-astra', name: 'GPT-6 Astra', type: 'chat', context: 1_050_000, input: 10, output: 50 },
    { id: 'gpt-6-sol', name: 'GPT-6 Sol', type: 'chat', context: 1_050_000, input: 2, output: 10 },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna', type: 'chat', context: 1_050_000, input: 0.1, output: 0.5 },
    { id: 'gpt-5.5', name: 'GPT-5.5', type: 'chat', context: 1_050_000, input: 5, output: 30 },
    { id: 'gpt-5.3-codex', name: 'GPT-5.3 Codex', type: 'code', context: 400_000, input: 1.75, output: 14 },
    { id: 'gpt-image-2.5-flare', name: 'GPT Image 2.5 Flare', type: 'image', input: 5, output: 30 },
    { id: 'gpt-image-2.5-sunburst', name: 'GPT Image 2.5 Sunburst', type: 'image', input: 5, output: 30 },
    { id: 'gpt-realtime-2.1', name: 'GPT Realtime 2.1', type: 'audio', input: 4, output: 24 },
    { id: 'gpt-realtime-2.1-mini', name: 'GPT Realtime 2.1 mini', type: 'audio', input: 0.6, output: 2.4 },
    { id: 'gpt-transcribe', name: 'GPT Transcribe', type: 'audio' },
    { id: 'gpt-4o-mini-tts', name: 'GPT-4o mini TTS', type: 'audio' },
    { id: 'text-embedding-3-large', name: 'Text Embedding 3 Large', type: 'embedding', context: 8_191, input: 0.13 },
    { id: 'text-embedding-3-small', name: 'Text Embedding 3 Small', type: 'embedding', context: 8_191, input: 0.02 },
  ],
  modelTypes: ['chat', 'vision', 'code', 'embedding', 'audio', 'image'],
  regions: ['global', 'us', 'eu'],
  website: 'https://openai.com/api',
  docs: 'https://developers.openai.com/api/docs',
  statusPage: 'https://status.openai.com',
  popularity: 1,
  verified: '2026-09-25',
  api: {
    protocol: 'openai',
    auth: 'bearer',
    baseUrl: 'https://api.openai.com/v1',
    keyPrefix: 'sk-proj-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    pricingUrl: 'https://developers.openai.com/api/docs/pricing',
    test: {},
    modelList: {},
  },
  subscription: {
    cli: 'codex',
    plans: ['Plus', 'Pro', 'Business', 'Enterprise', 'Edu'],
    billing:
      "Counts against your ChatGPT plan's Codex limits; OpenAI sells extra credits when they run out.",
    policy: {
      status: 'allowed-with-conditions',
      summary:
        'Runs the official Codex CLI with your own ChatGPT sign-in (device code). Credentials stay in your runtime.',
      source: 'https://learn.chatgpt.com/docs/auth',
    },
  },
});
