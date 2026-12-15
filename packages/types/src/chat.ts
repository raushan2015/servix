// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * AI Chat: a person asks for something to be done on the server, and an AI agent they are signed in to
 * (AI Agents) does it — every command through one guarded tool, shown in the answer as it runs.
 */

/** How much the assistant may do on the server without asking first (Settings › Security Policies). */
export type ChatCommandPolicy =
  /** Only commands that look at the server run at once; everything else waits for a yes. */
  | 'ask_changes'
  /** Sandbox Mode (root mode): nothing waits — the assistant reads, writes and runs anything. */
  | 'never_ask';

/** How a command was judged before it ran. */
export type ChatCommandRisk = 'read' | 'change' | 'irreversible';

/** What kind of concrete action the AI agent is performing while answering. */
export type ChatActivityAction =
  | 'thinking'
  | 'reading'
  | 'searching'
  | 'writing'
  | 'editing'
  | 'creating'
  | 'deleting'
  | 'fetching'
  | 'running'
  | 'planning';

/** One live or completed activity step emitted by the AI agent (reading a file, editing, creating, running a command…). */
export interface ChatActivity {
  id: string;
  action: ChatActivityAction;
  /** File path, search pattern, URL, or short summary of the action target. */
  target: string;
  /** Tool or source name when helpful (e.g. "Read", "Edit", "run_command"). */
  tool: string | null;
  state: 'running' | 'done' | 'failed';
  at: string;
}

/** One command of an answer. */
export interface ChatStep {
  id: string;
  command: string;
  /** What the assistant said it is for. */
  reason: string | null;
  risk: ChatCommandRisk;
  /** waiting: for the person's yes or no · ran · denied: the person said no · expired: the answer ended before anyone decided. */
  state: 'waiting' | 'running' | 'ran' | 'denied' | 'expired';
  exitCode: number | null;
  /** The end of what the command printed. */
  output: string | null;
  /** It ran because the person said yes to it. */
  approved: boolean;
  at: string;
}

/** The AI agent and model a chat is answered by. */
export interface ChatModelRef {
  /** The agent CLI ("claude-code"). */
  tool: string;
  toolName: string;
  /** "default": whatever the plan answers with when nothing is chosen. */
  id: string;
  name: string;
}

export interface ChatListItem {
  id: string;
  title: string;
  /** Where the conversation is held: here, or in the person's Telegram chat with their bot. */
  channel: 'web' | 'telegram';
  lastMessageAt: string;
  preview: string | null;
  /** null: the first signed-in agent answers. */
  model: ChatModelRef | null;
}

export type ChatAttachmentOrigin = 'uploaded' | 'modified' | 'created';

export interface ChatAttachment {
  id: string;
  name: string;
  /** Relative path inside the chat's workspace folder (e.g. "nginx.conf" or "out/report.pdf"). */
  relPath: string;
  mimeType: string;
  size: number;
  origin: ChatAttachmentOrigin;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  authorName: string;
  content: string;
  status: 'pending' | 'done' | 'failed';
  /** Assistant messages: "tool/model" that wrote it. */
  model: string | null;
  steps: ChatStep[];
  activities: ChatActivity[];
  attachments: ChatAttachment[];
  createdAt: string;
}

export interface ChatDetail extends ChatListItem {
  messages: ChatMessageItem[];
}

/** GET /chats/models — an AI agent the server is signed in to, and the models its plan offers. */
export interface ChatModelProvider {
  tool: string;
  name: string;
  /** true: the list was read from the agent itself; false: the built-in list. */
  fromAccount: boolean;
  models: { id: string; name: string }[];
}
