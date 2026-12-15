// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliKey, CliToolDefinition } from '../cli-types.js';
import aider from './aider.js';
import amp from './amp.js';
import antigravityCli from './antigravity-cli.js';
import auggie from './auggie.js';
import claudeCode from './claude-code.js';
import codex from './codex.js';
import copilotCli from './copilot-cli.js';
import crush from './crush.js';
import cursorCli from './cursor-cli.js';
import droid from './droid.js';
import geminiCli from './gemini-cli.js';
import goose from './goose.js';
import hermes from './hermes.js';
import kimiCli from './kimi-cli.js';
import kiroCli from './kiro-cli.js';
import mistralVibe from './mistral-vibe.js';
import opencode from './opencode.js';
import orca from './orca.js';
import pi from './pi.js';
import qwenCode from './qwen-code.js';

/** Every supported vendor CLI. Add a tool = add a file + one line here. */
export const CLI_TOOLS: CliToolDefinition[] = [
  claudeCode,
  codex,
  antigravityCli,
  geminiCli,
  copilotCli,
  pi,
  hermes,
  opencode,
  cursorCli,
  qwenCode,
  amp,
  kiroCli,
  kimiCli,
  droid,
  auggie,
  goose,
  mistralVibe,
  aider,
  crush,
  orca,
];

export const cliTool = (key: string): CliToolDefinition | undefined =>
  CLI_TOOLS.find((t) => t.key === (key as CliKey));
