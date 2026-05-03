import { useState, useRef, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WsEvent } from '@/api/maxxieAgent';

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

export function useMaxxieAgent() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [tokens, setTokens] = useState<TokenStats>({ input: 0, output: 0, total: 0, calls: 0 });
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    // Resume existing session if one is saved
    const savedSid = sessionStorage.getItem('maxxie_session_id');
    const wsUrl = `${proto}://${window.location.host}/ws/v1/chat${savedSid ? `?session_id=${savedSid}` : ''}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setIsConnected(true);

    ws.onclose = () => {
      setIsConnected(false);
      reconnectRef.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => setIsConnected(false);

    ws.onmessage = (e) => {
      const data: WsEvent = JSON.parse(e.data);
      const ts = new Date().toISOString();

      switch (data.type) {
        case 'session':
          setSession(data as unknown as SessionInfo);
          // Persist session ID so reconnects resume the same session
          if ((data as any).session_id) {
            sessionStorage.setItem('maxxie_session_id', (data as any).session_id);
          }
          // Refresh sidebar session list
          queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
          break;

        case 'history':
          const historyMsgs = (data.messages as any[]).map(m => ({
            id: crypto.randomUUID(),
            type: m.role,
            content: m.content,
            timestamp: ts,
          }));
          setMessages(historyMsgs);
          break;

        case 'thinking':
          setIsProcessing(true);
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            return [...filtered, { id: 'thinking', type: 'thinking', content: data.content as string, timestamp: ts }];
          });
          break;

        case 'text_delta':
          setIsProcessing(false);
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            const last = filtered[filtered.length - 1];
            if (last && last.type === 'assistant' && last.isStreaming) {
              const updated = [...filtered];
              updated[updated.length - 1] = { ...last, content: last.content + data.content };
              return updated;
            } else {
              return [...filtered, { id: crypto.randomUUID(), type: 'assistant', content: data.content as string, timestamp: ts, isStreaming: true }];
            }
          });
          break;

        case 'text':
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            const last = filtered[filtered.length - 1];
            if (last && last.type === 'assistant' && last.isStreaming) {
              const updated = [...filtered];
              updated[updated.length - 1] = { ...last, content: data.content as string, isStreaming: false };
              return updated;
            } else {
              return [...filtered, { id: crypto.randomUUID(), type: 'assistant', content: data.content as string, timestamp: ts }];
            }
          });
          break;

        case 'tool_call':
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            return [...filtered, {
              id: crypto.randomUUID(), type: 'tool_call',
              content: `Using ${data.name}...`,
              toolName: data.name as string,
              toolArgs: data.args as Record<string, unknown>,
              timestamp: ts,
            }];
          });
          break;

        case 'tool_result':
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            return [...filtered, {
              id: crypto.randomUUID(), type: 'tool_result',
              content: data.result as string,
              toolName: data.name as string,
              timestamp: ts,
            }];
          });
          break;

        case 'info':
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            return [...filtered, { id: crypto.randomUUID(), type: 'info', content: data.content as string, timestamp: ts }];
          });
          break;

        case 'tokens':
          setTokens({ input: data.input as number, output: data.output as number, total: data.total as number, calls: data.calls as number });
          break;

        case 'done':
          setIsProcessing(false);
          setMessages(prev => prev.filter(m => m.type !== 'thinking'));
          break;

        case 'error':
          setIsProcessing(false);
          setMessages(prev => {
            const filtered = prev.filter(m => m.type !== 'thinking');
            return [...filtered, { id: crypto.randomUUID(), type: 'info', content: `❌ ${data.content}`, timestamp: ts }];
          });
          break;
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const sendMessage = useCallback((content: string, fileUrls?: string[]) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const ts = new Date().toISOString();
    setMessages(prev => [...prev, { id: crypto.randomUUID(), type: 'user', content, file_urls: fileUrls, timestamp: ts }]);
    wsRef.current.send(JSON.stringify({ type: 'message', content, file_urls: fileUrls, session_id: session?.session_id }));
  }, [session]);

  const sendCommand = useCallback((command: string, extra?: Record<string, unknown>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'command', command, ...extra }));
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    sendCommand('clear');
  }, [sendCommand]);

  const switchModel = useCallback((modelId: string) => {
    sendCommand('switch_model', { model_id: modelId });
  }, [sendCommand]);

  const newSession = useCallback(() => {
    setMessages([]);
    sessionStorage.removeItem('maxxie_session_id');
    sendCommand('new_session');
  }, [sendCommand]);

  const loadSession = useCallback((sessionId: string) => {
    setMessages([]);
    sessionStorage.setItem('maxxie_session_id', sessionId);
    sendCommand('load_session', { session_id: sessionId });
  }, [sendCommand]);

  return {
    messages, isConnected, isProcessing, session, tokens,
    sendMessage, sendCommand, clearChat, switchModel, newSession, loadSession,
  };
}
