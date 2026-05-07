import { useState, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { maxxieApi } from '@/api/maxxieAgent';

export interface AgentMessage {
  id: string;
  type: 'user' | 'assistant' | 'tool_call' | 'tool_result' | 'info' | 'thinking';
  content: string;
  file_urls?: string[];
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  timestamp: string;
  isStreaming?: boolean;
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

const API = '/api/v1';

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

export function useMaxxieAgent() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isConnected, setIsConnected] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [tokens, setTokens] = useState<TokenStats>({ input: 0, output: 0, total: 0, calls: 0 });
  const [speedMode, setSpeedMode] = useState<'fast' | 'reasoning'>('fast');
  const queryClient = useQueryClient();

  const handleEvent = useCallback((data: Record<string, any>) => {
    const ts = new Date().toISOString();
    switch (data.type) {
      case 'session':
        setSession(data as SessionInfo);
        if (data.session_id) sessionStorage.setItem('maxxie_session_id', data.session_id as string);
        queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
        break;
      case 'thinking':
        if (speedMode === 'fast') {
          break;
        }
        setIsProcessing(true);
        setMessages(prev => {
          const filtered = prev.filter(m => m.type !== 'thinking');
          return [...filtered, { id: 'thinking', type: 'thinking', content: String(data.content || 'Processing...'), timestamp: ts }];
        });
        break;
      case 'text_delta':
        setIsProcessing(false);
        setMessages(prev => {
          const filtered = prev.filter(m => m.type !== 'thinking');
          const last = filtered[filtered.length - 1];
          if (last && last.type === 'assistant' && last.isStreaming) {
            const updated = [...filtered];
            updated[updated.length - 1] = { ...last, content: last.content + String(data.content || '') };
            return updated;
          }
          return [...filtered, { id: generateId(), type: 'assistant', content: String(data.content || ''), timestamp: ts, isStreaming: true }];
        });
        break;
      case 'text':
        setMessages(prev => {
          const filtered = prev.filter(m => m.type !== 'thinking');
          const last = filtered[filtered.length - 1];
          if (last && last.type === 'assistant' && last.isStreaming) {
            const updated = [...filtered];
            updated[updated.length - 1] = { ...last, content: String(data.content || ''), isStreaming: false };
            return updated;
          }
          return [...filtered, { id: generateId(), type: 'assistant', content: String(data.content || ''), timestamp: ts }];
        });
        break;
      case 'tool_call':
        if (speedMode === 'fast') {
          break;
        }
        setMessages(prev => [...prev.filter(m => m.type !== 'thinking'), {
          id: generateId(),
          type: 'tool_call',
          content: `Using ${String(data.name || 'tool')}...`,
          toolName: String(data.name || ''),
          toolArgs: (data.args || {}) as Record<string, unknown>,
          timestamp: ts,
        }]);
        break;
      case 'tool_result':
        if (speedMode === 'fast') {
          break;
        }
        setMessages(prev => [...prev.filter(m => m.type !== 'thinking'), {
          id: generateId(),
          type: 'tool_result',
          content: String(data.result || ''),
          toolName: String(data.name || ''),
          timestamp: ts,
        }]);
        break;
      case 'info':
        setMessages(prev => [...prev.filter(m => m.type !== 'thinking'), {
          id: generateId(),
          type: 'info',
          content: String(data.content || ''),
          timestamp: ts,
        }]);
        break;
      case 'tokens':
        setTokens({
          input: Number(data.input || 0),
          output: Number(data.output || 0),
          total: Number(data.total || 0),
          calls: Number(data.calls || 0),
        });
        break;
      case 'done':
        setIsProcessing(false);
        setMessages(prev => prev.filter(m => m.type !== 'thinking').map(m => m.isStreaming ? { ...m, isStreaming: false } : m));
        queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
        break;
      case 'error':
        setIsProcessing(false);
        setMessages(prev => [...prev.filter(m => m.type !== 'thinking'), {
          id: generateId(),
          type: 'info',
          content: `Error: ${String(data.content || 'Unknown error')}`,
          timestamp: ts,
        }]);
        break;
      default:
        break;
    }
  }, [queryClient, speedMode]);

  const getToolPrefs = () => {
    try {
      const raw = localStorage.getItem('maxxie_tool_settings');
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
    sessionStorage.setItem('maxxie_session_id', sess.session_id);
    queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
    return sess;
  }, [queryClient, session]);

  const loadSession = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    setMessages([]);
    const info = await maxxieApi.getSession(sessionId);
    setSession({
      session_id: info.session_id,
      model: info.model,
      workspace: info.workspace,
      sandbox_dir: info.sandbox_dir,
    });
    const history = await maxxieApi.getHistory(sessionId);
    const ts = new Date().toISOString();
    const historyMsgs = history.history.map(m => ({
      id: generateId(),
      type: m.role as AgentMessage['type'],
      content: m.content,
      file_urls: m.file_urls,
      timestamp: ts,
    }));
    setMessages(historyMsgs);
    sessionStorage.setItem('maxxie_session_id', sessionId);
    queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
  }, [queryClient]);

  useEffect(() => {
    const savedSid = sessionStorage.getItem('maxxie_session_id');
    if (!savedSid) return;
    loadSession(savedSid).catch(() => {
      sessionStorage.removeItem('maxxie_session_id');
      setSession(null);
      setMessages([]);
    });
  }, [loadSession]);

  const sendMessage = useCallback(async (content: string, fileUrls?: string[], requestedSpeedMode: string = 'fast') => {
    const trimmed = content.trim();
    if (!trimmed && !(fileUrls && fileUrls.length)) return;
    if (isProcessing) return;
    const nextMode = requestedSpeedMode === 'reasoning' ? 'reasoning' : 'fast';
    setSpeedMode(nextMode);

    const ts = new Date().toISOString();
    setMessages(prev => [...prev, { id: generateId(), type: 'user', content: trimmed, file_urls: fileUrls, timestamp: ts }]);
    setIsProcessing(true);

    try {
      const current = await ensureSession();
      if (!current) throw new Error('No active session');

      const res = await fetch(`${API}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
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
      setIsProcessing(false);
      setMessages(prev => [...prev.filter(m => m.type !== 'thinking'), {
        id: generateId(),
        type: 'info',
        content: `Error: ${(e as Error).message}`,
        timestamp: new Date().toISOString(),
      }]);
    }
  }, [ensureSession, handleEvent, isProcessing]);

  const clearChat = useCallback(async () => {
    setMessages([]);
    if (session?.session_id) {
      await maxxieApi.resetSession(session.session_id);
      queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
    }
  }, [queryClient, session]);

  const switchModel = useCallback(async (modelId: string) => {
    const current = await ensureSession();
    if (!current) return;
    await maxxieApi.switchModel(current.session_id, modelId);
    setSession(prev => prev ? { ...prev, model: modelId } : prev);
  }, [ensureSession]);

  const newSession = useCallback(async () => {
    setMessages([]);
    const created = await maxxieApi.createSession();
    const sess: SessionInfo = {
      session_id: created.session_id,
      model: created.model,
      workspace: created.workspace,
      sandbox_dir: created.sandbox_dir,
    };
    setSession(sess);
    sessionStorage.setItem('maxxie_session_id', sess.session_id);
    queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
  }, [queryClient]);

  const closeSession = useCallback(() => {
    setSession(null);
    setMessages([]);
    sessionStorage.removeItem('maxxie_session_id');
    queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
  }, [queryClient]);

  const sendCommand = useCallback(async (command: string, extra?: Record<string, unknown>) => {
    if (command === 'clear') {
      await clearChat();
      return;
    }
    if (command === 'new_session') {
      await newSession();
      return;
    }
    if (command === 'load_session' && typeof extra?.session_id === 'string') {
      await loadSession(extra.session_id);
      return;
    }
    if (command === 'switch_model' && typeof extra?.model_id === 'string') {
      await switchModel(extra.model_id);
    }
  }, [clearChat, loadSession, newSession, switchModel]);

  return {
    messages, isConnected, isProcessing, session, tokens, speedMode,
    sendMessage, sendCommand, clearChat, switchModel, newSession, loadSession, closeSession,
  };
}
