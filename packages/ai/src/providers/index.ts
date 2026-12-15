// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProviderDefinition } from '../provider-types.js';
import aider from './aider.js';
import amp from './amp.js';
import anthropic from './anthropic.js';
import augment from './augment.js';
import copilot from './copilot.js';
import crush from './crush.js';
import cursor from './cursor.js';
import factory from './factory.js';
import google from './google.js';
import goose from './goose.js';
import hermes from './hermes.js';
import kimi from './kimi.js';
import kiro from './kiro.js';
import mistral from './mistral.js';
import openai from './openai.js';
import opencode from './opencode.js';
import pi from './pi.js';
import qwen from './qwen.js';

/** The makers of the agent CLIs Servix installs: whose plan each one signs in to. Add one = add a file + one line here. */
export const AI_PROVIDERS: ProviderDefinition[] = [
  openai,
  anthropic,
  google,
  copilot,
  pi,
  hermes,
  opencode,
  cursor,
  qwen,
  amp,
  kiro,
  kimi,
  factory,
  augment,
  goose,
  mistral,
  aider,
  crush,
];

export const aiProviderDefinition = (key: string): ProviderDefinition | undefined => AI_PROVIDERS.find((p) => p.key === key);
