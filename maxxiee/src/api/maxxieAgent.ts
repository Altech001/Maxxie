/**
 * Maxxie Agent API client.
 * Provides typed functions for all backend endpoints and a WebSocket hook.
 */

const API = '/api/v1';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface AgentSession {
  session_id: string;
  model: string;
  workspace: string;
  sandbox_dir: string;
  title?: string;
  message_count?: number;
  token_summary?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SessionHistoryMessage {
  role: string;
  content: string | Array<Record<string, unknown>>;
  file_urls?: string[];
  created_at?: string;
}

export interface SessionDetails extends AgentSession {
  messages: SessionHistoryMessage[];
  artifacts?: Artifact[];
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  total_calls?: number;
}

export interface SearchResult {
  message_id: number;
  session_id: string;
  role: string;
  content_preview: string;
  content?: string;
  score: number;
  created_at?: string;
}

export interface AgentModel {
  id: string;
  name: string;
  provider: string;
  category: string;
}

export interface TokenInfo {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  total_calls: number;
  summary: string;
}

export interface SandboxFile {
  path: string;
  size: number;
  ext: string;
}

export interface FilePreview {
  path: string;
  mime: string;
  size: number;
  encoding: string;
  content: string;
}

export interface Artifact {
  name: string;
  path: string;
  size: number;
  ext: string;
  mime: string;
  source: string;
}

// ─── WebSocket event types ──────────────────────────────────────────────────

export type WsEventType =
  | 'session' | 'thinking' | 'text' | 'tool_call'
  | 'tool_result' | 'tokens' | 'done' | 'error' | 'info' | 'history' | 'text_delta' | 'retrieval' | 'sources';

export interface WsEvent {
  type: WsEventType;
  [key: string]: unknown;
}

// ─── REST helpers ───────────────────────────────────────────────────────────

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`);
  return res.json();
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`);
  return res.json();
}

async function del<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`);
  return res.json();
}

// ─── Exported API ───────────────────────────────────────────────────────────

export const maxxieApi = {
  // Health
  // health: () => get<{ status: string }>('/health'),

  // Sessions
  createSession: () => post<AgentSession>('/sessions'),
  listSessions: () => get<AgentSession[]>('/sessions'),
  getSession: (id: string) => get<SessionDetails>(`/sessions/${id}`),
  resetSession: (id: string) => post<{ status: string }>(`/sessions/${id}/reset`),
  deleteSession: (id: string) => del<{ status: string }>(`/sessions/${id}`),
  getTokens: (id: string) => get<TokenInfo>(`/sessions/${id}/tokens`),
  getHistory: (id: string) => get<{ history: SessionHistoryMessage[] }>(`/sessions/${id}/history`),

  // Models
  listModels: () => get<{ models: AgentModel[] }>('/models'),
  switchModel: (sessionId: string, modelId: string) =>
    post<{ status: string; model: string }>(`/sessions/${sessionId}/model`, { model_id: modelId }),

  // Sandbox
  getSandboxInfo: (id: string) => get<{ sandbox_info: string }>(`/sessions/${id}/sandbox`),
  listSandboxFiles: (id: string) => get<{ files: SandboxFile[] }>(`/sessions/${id}/sandbox/files`),
  sandboxExec: (id: string, command: string) =>
    post<{ result: string }>(`/sessions/${id}/sandbox/exec`, { command }),
  sandboxInstall: (id: string, packages: string) =>
    post<{ result: string }>(`/sessions/${id}/sandbox/install`, { packages }),

  // Files
  previewFile: (path: string) => get<FilePreview>(`/files/preview?path=${encodeURIComponent(path)}`),
  downloadUrl: (path: string) => `${API}/files/download?path=${encodeURIComponent(path)}`,
  uploadFile: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API}/files/upload`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`);
    return res.json() as Promise<{ url: string }>;
  },

  // Artifacts
  listArtifacts: (id: string) => get<{ artifacts: Artifact[] }>(`/sessions/${id}/artifacts`),

  // Image generation
  generateImage: (prompt: string, model?: string) =>
    post<{ enhanced_prompt: string; original_prompt: string; image_url: string }>('/generate/image', { prompt, model }),

  // Semantic search
  searchHistory: (query: string, topK = 10, sessionId?: string) =>
    get<{ results: SearchResult[]; query: string; total: number }>(
      `/search?q=${encodeURIComponent(query)}&top_k=${topK}${sessionId ? `&session_id=${sessionId}` : ''}`
    ),
};
