// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * The AI agents Servix installs on the server and keeps up to date: the vendors' own command-line programs
 * (Claude Code, Codex, Antigravity…). One file per tool in ./cli-tools. These are data: the host agent installs,
 * updates and runs them. The one a person is signed in to also answers in AI Chat (`headless`).
 */
export type CliKey =
  | 'claude-code'
  | 'codex'
  | 'antigravity-cli'
  | 'gemini-cli'
  | 'copilot-cli'
  | 'pi'
  | 'hermes'
  | 'opencode'
  | 'cursor-cli'
  | 'qwen-code'
  | 'amp'
  | 'kiro-cli'
  | 'kimi-cli'
  | 'droid'
  | 'auggie'
  | 'goose'
  | 'mistral-vibe'
  | 'aider'
  | 'crush'
  | 'orca';

/** Generic prerequisite names; each package manager maps them to its own package names. */
export type Prerequisite =
  | 'curl'
  | 'ca-certificates'
  | 'git'
  | 'bash'
  | 'tar'
  | 'xz'
  | 'gzip'
  | 'unzip'
  | 'ripgrep'
  | 'procps';

export type InstallMethod =
  /** Vendor's official install script (installs under $HOME). */
  | { kind: 'script'; command: string; binDir: string }
  /** npm package installed globally into the Servix tools prefix. */
  | { kind: 'npm'; package: string; minNode: number; /** Extra npm flags the vendor asks for (e.g. --ignore-scripts). */ flags?: string };

export interface HeadlessOptions {
  prompt: string;
  model?: string;
  /** Appended to the tool's own system prompt (role, task, rules). */
  systemPrompt?: string;
  /** Path of a JSON file with Servix's MCP server (the server tools of AI Chat), for CLIs that take one on the command line. */
  mcpConfigPath?: string;
  /** Names of Servix's MCP servers set up for this run, for CLIs that must be told which ones to use. */
  mcpServers?: string[];
  /** Optional isolated per-user agent profile slug (e.g. Hermes `-p <profile>`). */
  profile?: string;
  /** Optional session ID to resume within the user's isolated profile. */
  resumeSessionId?: string;
  maxTurns?: number;
}

/** One thing that happened in a headless run, normalized across vendors. */
export interface RunEvent {
  kind: 'system' | 'text' | 'thinking' | 'tool' | 'tool_result' | 'error';
  text: string;
}

export interface RunUsage {
  inputTokens: number;
  outputTokens: number;
  /** As the CLI reports it (Claude Code: API-equivalent cost); null when unknown. */
  costUsd: number | null;
}

export interface ParsedOutput {
  events: RunEvent[];
  /** Totals for the whole run, when the CLI reports them. */
  usage?: RunUsage;
  model?: string;
  /** Session ID reported by the CLI (e.g. Hermes stream-json init/result), for per-user resumption. */
  sessionId?: string;
  /** The run's own verdict and closing message. */
  final?: { ok: boolean; summary: string };
}

/** Stateful line parser for one run's output (create one per run). */
export type OutputParser = (line: string) => ParsedOutput;

export interface CliToolDefinition {
  key: CliKey;
  name: string;
  vendor: string;
  /** Provider file this tool belongs to (packages/ai/src/providers/<key>.ts). None: it signs in to nobody's plan. */
  providerKey?: string;
  binary: string;
  homepage: string;
  docs: string;
  /** Tried in order; the first that works on the detected OS wins. */
  install: InstallMethod[];
  prerequisites: Prerequisite[];
  /** Folder under $HOME where the tool keeps its own settings and login. Servix never reads the login. */
  configDir: string;
  /** Environment variable that relocates configDir, when the tool has one. */
  configDirEnv?: string;
  /**
   * It is a server of its own that other devices connect to (Orca), not a program a person signs in to: `status`
   * then says whether that server is running.
   */
  server?: boolean;
  commands: {
    version: string[];
    /**
     * How "signed in?" is answered: a command whose exit code says it, or the
     * presence (never the content) of a file the tool writes after sign-in.
     */
    status: { kind: 'command'; argv: string[]; json: boolean } | { kind: 'file'; path: string };
    /** Interactive sign-in the user runs in the web terminal (vendor's own flow). null: it has none. */
    login: string[] | null;
    logout: string[] | null;
    /** What "Open" starts in the web terminal, where that is not the program by itself. */
    open?: string[];
  };
  /**
   * Models a person can pick in AI Chat beside the plan's own default:
   * a fixed list, or a shell command that prints one "id<TAB>name" per line.
   */
  chatModels?: { list?: { id: string; name: string }[]; command?: string };
  /** Extra environment for the login terminal (e.g. print the URL instead of opening a browser). */
  loginEnv?: Record<string, string>;
  /**
   * Where the newest release is announced, to say "an update is there": the npm package, the GitHub repository
   * whose latest release counts, or a manifest/version URL. Without it the tool can still be updated, only not compared.
   */
  latest?:
    | { npm: string }
    | { github: string }
    | { url: string; field?: string; pattern?: string };
  /** The tool's own update command, where it has one; otherwise an update installs it again the way it was installed. */
  update?: string;
  /** How it is taken off the server, where that is more than removing its program from the home folder. */
  uninstall?: string;
  /**
   * Argument vector for one answer in AI Chat. The run is on the server itself and as root, so the tool's own
   * ways of changing things (its shell, its file writing) are switched off here: what it does to the server goes
   * through Servix's `run_command` tool, where it is checked, shown to the person and written down.
   * Without it the tool does not answer in AI Chat.
   */
  headless?: (o: HeadlessOptions) => string[];
  /**
   * What such a run is given on its standard input: the conversation. Never on the command line — there every
   * user of the server could read it (`ps`), and a single argument ends at about 128 KB, which a long conversation
   * with command output passes.
   */
  headlessInput?: (o: HeadlessOptions) => string;
  /** Extra environment of such a run, given the home folder it runs in. */
  headlessEnv?: (home: string) => Record<string, string>;
  /** Output of `headless` is newline-delimited JSON events. */
  streamsJson?: boolean;
  /** Turns the headless output into run events, usage and the final verdict. */
  createParser?: () => OutputParser;
}

/** Keeps what the file itself says it has (a tool with `headless` is known to have it). */
export const defineCliTool = <T extends CliToolDefinition>(d: T) => d;
