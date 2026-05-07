/**
 * Shared TypeScript types for the Maxxie application.
 */

// ─── Chat Message Types ─────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  parts?: MessagePart[];
  content?: string;
  createdAt?: Date;
}

export type MessagePart =
  | { type: "text"; text: string }
  | { type: "tool-invocation"; toolInvocation: ToolInvocation }
  | { type: "data-ui"; data: DataUIPart };

export interface ToolInvocation {
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  state: "call" | "result" | "approval-required" | "approval-responded";
  result?: unknown;
}

export interface DataUIPart {
  type: string;
  data: any;
  transient?: boolean;
}

export type CustomUIDataTypes = {
  "data-textDelta": string;
  "data-codeDelta": string;
  "data-sheetDelta": string;
  "data-imageDelta": string;
  "data-suggestion": Suggestion;
};

// ─── Document / Artifact Types ──────────────────────────────────────────────

export interface Document {
  id: string;
  title: string;
  kind: string;
  content: string;
  createdAt: Date;
  userId: string;
}

export interface Vote {
  messageId: string;
  chatId: string;
  isUpvoted: boolean;
}

export interface Suggestion {
  id: string;
  documentId: string;
  originalText: string;
  suggestedText: string;
  description?: string;
  isResolved?: boolean;
  createdAt?: Date;
}

// ─── Attachment ─────────────────────────────────────────────────────────────

export interface Attachment {
  url: string;
  name: string;
  contentType: string;
}
