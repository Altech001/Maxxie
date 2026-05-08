import { useState, useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { maxxieApi } from "@/api/maxxieAgent";
import {
  dedupeSources,
  extractReferencesFromText,
  parseToolSources,
  type SourceReference,
} from "@/lib/sources";

export interface AgentMessage {
  id: string;
  type:
    | "user"
    | "assistant"
    | "tool_call"
    | "tool_result"
    | "info"
    | "thinking"
    | "retrieval";
  content: string;
  file_urls?: string[];
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  timestamp: string;
  isStreaming?: boolean;
  sources?: SourceReference[];
  cached?: boolean;
}

interface SessionInfo {
  session_id: string;
  model: string;
  workspace: string;
  sandbox_dir: string;
}

interface TokenStats {
  input: number;
  output: number;
  total: number;
  calls: number;
}

interface CachedMessage {
  id: string;
  type: AgentMessage["type"];
  content: string;
  timestamp: string;
  file_urls?: string[];
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  isStreaming?: boolean;
  sources?: SourceReference[];
  cached?: boolean;
}

const API = "/api/v1";
const HISTORY_CACHE_PREFIX = "maxxie_history_";

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

function historyCacheKey(sessionId: string) {
  return `${HISTORY_CACHE_PREFIX}${sessionId}`;
}

function toPersistableMessages(messages: AgentMessage[]): CachedMessage[] {
  return messages
    .filter((message) => message.type !== "thinking" && message.type !== "retrieval")
    .slice(-250)
    .map((message) => ({
      id: message.id,
      type: message.type,
      content: message.content,
      timestamp: message.timestamp,
      ...(message.file_urls ? { file_urls: message.file_urls } : {}),
      ...(message.toolName ? { toolName: message.toolName } : {}),
      ...(message.toolArgs ? { toolArgs: message.toolArgs } : {}),
      ...(message.isStreaming ? { isStreaming: false } : {}),
      ...(message.sources?.length ? { sources: message.sources } : {}),
      ...(message.cached ? { cached: true } : {}),
    }));
}

function fromCachedMessages(raw: string): AgentMessage[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => {
        let rawContent = String(item.content || "");
        let fileUrls = Array.isArray(item.file_urls) ? [...item.file_urls] : [];
        
        if (rawContent.startsWith("[") && rawContent.includes('"type"')) {
          try {
            const parsedArr = JSON.parse(rawContent);
            if (Array.isArray(parsedArr)) {
              const texts: string[] = [];
              for (const p of parsedArr) {
                if (p.type === "text" && p.text) texts.push(p.text);
                else if (p.type === "image_url" && p.image_url?.url) fileUrls.push(p.image_url.url);
              }
              rawContent = texts.join("\n");
            }
          } catch {}
        }

        return {
          id: String(item.id || generateId()),
          type: (item.type || "assistant") as AgentMessage["type"],
          content: rawContent,
          timestamp: String(item.timestamp || new Date().toISOString()),
          ...(fileUrls.length > 0 ? { file_urls: Array.from(new Set(fileUrls)) } : {}),
          ...(item.toolName ? { toolName: String(item.toolName) } : {}),
          ...(item.toolArgs && typeof item.toolArgs === "object"
            ? { toolArgs: item.toolArgs as Record<string, unknown> }
            : {}),
          ...(Array.isArray(item.sources) ? { sources: item.sources as SourceReference[] } : {}),
          ...(Boolean(item.cached) ? { cached: true } : {}),
        };
      });
  } catch {
    return [];
  }
}

export function useMaxxieAgent() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isConnected] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [tokens, setTokens] = useState<TokenStats>({
    input: 0,
    output: 0,
    total: 0,
    calls: 0,
  });
  const [speedMode, setSpeedMode] = useState<"fast" | "reasoning">("fast");
  const queryClient = useQueryClient();
  const pendingSourcesRef = useRef<SourceReference[]>([]);
  const loadSessionSeqRef = useRef(0);
  const loadInFlightRef = useRef<string | null>(null);
  const currentSessionIdRef = useRef<string | null>(null);
  const messageCountRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    currentSessionIdRef.current = session?.session_id ?? null;
  }, [session?.session_id]);

  useEffect(() => {
    messageCountRef.current = messages.length;
  }, [messages.length]);

  const handleEvent = useCallback(
    (data: Record<string, any>) => {
      const ts = new Date().toISOString();

      switch (data.type) {
        case "session":
          setSession(data as SessionInfo);
          if (data.session_id) {
            sessionStorage.setItem("maxxie_session_id", data.session_id as string);
          }
          queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
          break;

        case "thinking":
          if (speedMode === "fast") {
            break;
          }
          setIsProcessing(true);
          setMessages((prev) => {
            const filtered = prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            );
            return [
              ...filtered,
              {
                id: "thinking",
                type: "thinking",
                content: String(data.content || "Reasoning..."),
                timestamp: ts,
              },
            ];
          });
          break;

        case "retrieval":
          if (speedMode === "fast") {
            break;
          }
          setIsProcessing(true);
          setMessages((prev) => {
            const filtered = prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            );
            return [
              ...filtered,
              {
                id: "retrieval",
                type: "retrieval",
                content: String(data.content || "Retrieving sources..."),
                timestamp: ts,
              },
            ];
          });
          break;

        case "text_delta":
          setIsProcessing(false);
          setMessages((prev) => {
            const filtered = prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            );
            const last = filtered[filtered.length - 1];
            if (last && last.type === "assistant" && last.isStreaming) {
              const updated = [...filtered];
              updated[updated.length - 1] = {
                ...last,
                content: last.content + String(data.content || ""),
              };
              return updated;
            }

            const attachedSources =
              pendingSourcesRef.current.length > 0
                ? dedupeSources(pendingSourcesRef.current, 12)
                : undefined;

            return [
              ...filtered,
              {
                id: generateId(),
                type: "assistant",
                content: String(data.content || ""),
                timestamp: ts,
                isStreaming: true,
                ...(attachedSources ? { sources: attachedSources } : {}),
              },
            ];
          });
          break;

        case "text":
          setMessages((prev) => {
            const filtered = prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            );
            const last = filtered[filtered.length - 1];
            if (last && last.type === "assistant" && last.isStreaming) {
              const updated = [...filtered];
              updated[updated.length - 1] = {
                ...last,
                content: String(data.content || ""),
                isStreaming: false,
              };
              return updated;
            }

            const attachedSources =
              pendingSourcesRef.current.length > 0
                ? dedupeSources(pendingSourcesRef.current, 12)
                : undefined;

            return [
              ...filtered,
              {
                id: generateId(),
                type: "assistant",
                content: String(data.content || ""),
                timestamp: ts,
                ...(attachedSources ? { sources: attachedSources } : {}),
              },
            ];
          });
          break;

        case "tool_call":
          if (speedMode === "fast") {
            break;
          }
          setMessages((prev) => [
            ...prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            ),
            {
              id: generateId(),
              type: "tool_call",
              content: `Using ${String(data.name || "tool")}...`,
              toolName: String(data.name || ""),
              toolArgs: (data.args || {}) as Record<string, unknown>,
              timestamp: ts,
            },
          ]);
          break;

        case "tool_result":
          if (speedMode === "fast") {
            break;
          }
          const toolName = String(data.name || "");
          const toolResult = String(data.result || "");
          const parsedSources = parseToolSources(toolName, toolResult, data.sources);
          if (parsedSources.length > 0) {
            pendingSourcesRef.current = dedupeSources(
              [...pendingSourcesRef.current, ...parsedSources],
              20
            );
          }

          setMessages((prev) => [
            ...prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            ),
            {
              id: generateId(),
              type: "tool_result",
              content: toolResult,
              toolName,
              timestamp: ts,
              ...(parsedSources.length > 0 ? { sources: parsedSources } : {}),
            },
          ]);
          break;

        case "info":
          setMessages((prev) => [
            ...prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            ),
            {
              id: generateId(),
              type: "info",
              content: String(data.content || ""),
              timestamp: ts,
            },
          ]);
          break;

        case "tokens":
          setTokens({
            input: Number(data.input || 0),
            output: Number(data.output || 0),
            total: Number(data.total || 0),
            calls: Number(data.calls || 0),
          });
          break;

        case "done":
          setIsProcessing(false);
          pendingSourcesRef.current = [];
          setMessages((prev) =>
            prev
              .filter((message) => message.type !== "thinking" && message.type !== "retrieval")
              .map((message) =>
                message.isStreaming ? { ...message, isStreaming: false } : message
              )
          );
          queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
          break;

        case "error":
          setIsProcessing(false);
          pendingSourcesRef.current = [];
          setMessages((prev) => [
            ...prev.filter(
              (message) => message.type !== "thinking" && message.type !== "retrieval"
            ),
            {
              id: generateId(),
              type: "info",
              content: `Error: ${String(data.content || "Unknown error")}`,
              timestamp: ts,
            },
          ]);
          break;

        default:
          break;
      }
    },
    [queryClient, speedMode]
  );

  useEffect(() => {
    const currentSessionId = session?.session_id;
    if (!currentSessionId) return;

    const persistable = toPersistableMessages(messages);
    sessionStorage.setItem(historyCacheKey(currentSessionId), JSON.stringify(persistable));
  }, [messages, session?.session_id]);

  const getToolPrefs = () => {
    try {
      const raw = localStorage.getItem("maxxie_tool_settings");
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  const ensureSession = useCallback(async (): Promise<SessionInfo | null> => {
    if (session) return session;
    const created = await maxxieApi.createSession();
    const sess: SessionInfo = {
      session_id: created.session_id,
      model: created.model,
      workspace: created.workspace,
      sandbox_dir: created.sandbox_dir,
    };
    setSession(sess);
    sessionStorage.setItem("maxxie_session_id", sess.session_id);
    queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
    return sess;
  }, [queryClient, session]);

  const loadSession = useCallback(
    async (sessionId: string) => {
      if (!sessionId) return;
      if (loadInFlightRef.current === sessionId) return;
      if (currentSessionIdRef.current === sessionId && messageCountRef.current > 0) return;

      const requestSeq = ++loadSessionSeqRef.current;
      loadInFlightRef.current = sessionId;

      const cached = sessionStorage.getItem(historyCacheKey(sessionId));
      if (cached) {
        const cachedMessages = fromCachedMessages(cached);
        if (cachedMessages.length > 0) {
          setMessages(
            cachedMessages.map((message) => ({
              ...message,
              cached: true,
            }))
          );
        } else {
          setMessages([]);
        }
      } else {
        setMessages([]);
      }

      try {
        const info = await maxxieApi.getSession(sessionId);
        if (requestSeq !== loadSessionSeqRef.current) return;
        setSession({
          session_id: info.session_id,
          model: info.model,
          workspace: info.workspace,
          sandbox_dir: info.sandbox_dir,
        });

        const ts = new Date().toISOString();
        const historyMsgs: AgentMessage[] = (info.messages || []).map((message) => {
          let rawContent = "";
          let combinedUrls = [...(message.file_urls || [])];

          if (Array.isArray(message.content)) {
            const texts: string[] = [];
            for (const item of message.content) {
              if (item.type === "text" && item.text) {
                texts.push(String(item.text));
              } else if (item.type === "image_url" && (item.image_url as any)?.url) {
                combinedUrls.push(String((item.image_url as any).url));
              }
            }
            rawContent = texts.join("\n");
          } else if (typeof message.content === "string") {
            rawContent = message.content;
          } else {
            rawContent = JSON.stringify(message.content || "");
          }

          const sources =
            message.role === "assistant"
              ? dedupeSources(extractReferencesFromText(rawContent), 8)
              : [];

          return {
            id: generateId(),
            type: message.role as AgentMessage["type"],
            content: rawContent,
            file_urls: combinedUrls.length > 0 ? Array.from(new Set(combinedUrls)) : undefined,
            timestamp: ts,
            ...(sources.length > 0 ? { sources } : {}),
          };
        });
        setMessages(historyMsgs);
        sessionStorage.setItem(
          historyCacheKey(sessionId),
          JSON.stringify(toPersistableMessages(historyMsgs))
        );
        sessionStorage.setItem("maxxie_session_id", sessionId);
      } finally {
        if (loadInFlightRef.current === sessionId) {
          loadInFlightRef.current = null;
        }
      }
    },
    []
  );

  useEffect(() => {
    const savedSid = sessionStorage.getItem("maxxie_session_id");
    if (!savedSid) return;
    loadSession(savedSid).catch(() => {
      sessionStorage.removeItem("maxxie_session_id");
      setSession(null);
      setMessages([]);
    });
  }, [loadSession]);

  const sendMessage = useCallback(
    async (content: string, fileUrls?: string[], requestedSpeedMode: string = "fast") => {
      const trimmed = content.trim();
      if (!trimmed && !(fileUrls && fileUrls.length)) return;
      if (isProcessing) return;
      const nextMode = requestedSpeedMode === "reasoning" ? "reasoning" : "fast";
      setSpeedMode(nextMode);
      pendingSourcesRef.current = [];

      const ts = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          type: "user",
          content: trimmed,
          file_urls: fileUrls,
          timestamp: ts,
        },
      ]);
      setIsProcessing(true);

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      try {
        const current = await ensureSession();
        if (!current) throw new Error("No active session");

        const res = await fetch(`${API}/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: abortControllerRef.current.signal,
          body: JSON.stringify({
            content: trimmed,
            file_urls: fileUrls || [],
            session_id: current.session_id,
            speed_mode: nextMode,
            tool_prefs: getToolPrefs(),
          }),
        });
        if (!res.ok || !res.body) throw new Error(`Stream failed: ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine) continue;
            try {
              const evt = JSON.parse(trimmedLine) as Record<string, any>;
              handleEvent(evt);
            } catch {
              // Ignore malformed chunks
            }
          }
        }

        if (buffer.trim()) {
          try {
            handleEvent(JSON.parse(buffer.trim()) as Record<string, any>);
          } catch {
            // Ignore malformed tail chunk
          }
        }
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        setIsProcessing(false);
        pendingSourcesRef.current = [];
        setMessages((prev) => [
          ...prev.filter(
            (message) => message.type !== "thinking" && message.type !== "retrieval"
          ),
          {
            id: generateId(),
            type: "info",
            content: `Error: ${(e as Error).message}`,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    },
    [ensureSession, handleEvent, isProcessing]
  );

  const clearChat = useCallback(async () => {
    setMessages([]);
    if (session?.session_id) {
      sessionStorage.removeItem(historyCacheKey(session.session_id));
      await maxxieApi.resetSession(session.session_id);
      queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
    }
  }, [queryClient, session]);

  const switchModel = useCallback(
    async (modelId: string) => {
      const current = await ensureSession();
      if (!current) return;
      await maxxieApi.switchModel(current.session_id, modelId);
      setSession((prev) => (prev ? { ...prev, model: modelId } : prev));
    },
    [ensureSession]
  );

  const newSession = useCallback(async () => {
    setMessages([]);
    pendingSourcesRef.current = [];
    const created = await maxxieApi.createSession();
    const sess: SessionInfo = {
      session_id: created.session_id,
      model: created.model,
      workspace: created.workspace,
      sandbox_dir: created.sandbox_dir,
    };
    setSession(sess);
    sessionStorage.setItem("maxxie_session_id", sess.session_id);
    queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
  }, [queryClient]);

  const closeSession = useCallback(() => {
    setSession(null);
    setMessages([]);
    pendingSourcesRef.current = [];
    sessionStorage.removeItem("maxxie_session_id");
    queryClient.invalidateQueries({ queryKey: ["agent-sessions"] });
  }, [queryClient]);

  const editLocalMessage = useCallback((messageId: string, newContent: string) => {
    setMessages((prev) => prev.map(m => m.id === messageId ? { ...m, content: newContent } : m));
  }, []);

  const stopMessage = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsProcessing(false);
    pendingSourcesRef.current = [];
    setMessages((prev) =>
      prev
        .filter((message) => message.type !== "thinking" && message.type !== "retrieval")
        .map((message) =>
          message.isStreaming ? { ...message, isStreaming: false } : message
        )
    );
  }, []);

  const sendCommand = useCallback(
    async (command: string, extra?: Record<string, unknown>) => {
      if (command === "clear") {
        await clearChat();
        return;
      }
      if (command === "new_session") {
        await newSession();
        return;
      }
      if (command === "load_session" && typeof extra?.session_id === "string") {
        await loadSession(extra.session_id);
        return;
      }
      if (command === "switch_model" && typeof extra?.model_id === "string") {
        await switchModel(extra.model_id);
      }
    },
    [clearChat, loadSession, newSession, switchModel]
  );

  return {
    messages,
    isConnected,
    isProcessing,
    session,
    tokens,
    speedMode,
    sendMessage,
    sendCommand,
    clearChat,
    switchModel,
    newSession,
    loadSession,
    closeSession,
    editLocalMessage,
    stopMessage,
  };
}
