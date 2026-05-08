import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Menu } from 'lucide-react';
import { maxxieApi, type AgentSession } from '@/api/maxxieAgent';
import Sidebar, { type Conversation } from '../components/chat/Sidebar';
import ChatArea from '../components/chat/ChatArea';
import { useMaxxieAgent } from '@/hooks/useMaxxieAgent';
import { useSearchParams } from 'react-router-dom';
import { useModel } from '@/providers/ModelProvider';
import { ArtifactProvider } from '@/providers/ArtifactProvider';
import { ArtifactPanel } from '@/components/chat/artifact';
import { AnimatePresence } from 'framer-motion';
import { useArtifact } from '@/hooks/use-artifact';

const SESSION_LIST_CACHE_KEY = 'maxxie_session_list_cache_v1';

function readSessionListCache(): AgentSession[] {
  try {
    const raw = localStorage.getItem(SESSION_LIST_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSessionListCache(sessions: AgentSession[]) {
  try {
    localStorage.setItem(SESSION_LIST_CACHE_KEY, JSON.stringify(sessions));
  } catch {
    // ignore storage failures
  }
}

function ChatContent() {
  const { messages, isProcessing, isConnected, session, speedMode, sendMessage, newSession, loadSession, closeSession, switchModel, editLocalMessage, stopMessage } = useMaxxieAgent();
  const { activeModelId, setActiveModelId } = useModel();
  const { artifact } = useArtifact();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [optimisticActiveSessionId, setOptimisticActiveSessionId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefetchedSessionsRef = useRef<Set<string>>(new Set());

  const prefetchSession = useCallback(async (sessionId: string) => {
    if (!sessionId) return;
    if (prefetchedSessionsRef.current.has(sessionId)) return;
    prefetchedSessionsRef.current.add(sessionId);

    try {
      const history = await maxxieApi.getHistory(sessionId);
      const ts = new Date().toISOString();
      const normalized = history.history.map((message, index) => ({
        id: `prefetch-${sessionId}-${index}`,
        type: message.role === 'user' ? 'user' : 'assistant',
        content: typeof message.content === 'string' ? message.content : JSON.stringify(message.content || ''),
        file_urls: message.file_urls,
        timestamp: ts,
      }));
      sessionStorage.setItem(`maxxie_history_${sessionId}`, JSON.stringify(normalized));
    } catch {
      prefetchedSessionsRef.current.delete(sessionId);
    }
  }, []);

  // Auto-load session from URL query param (?session=xxx)
  useEffect(() => {
    const urlSession = searchParams.get('session');
    if (urlSession && isConnected && session?.session_id !== urlSession) {
      setOptimisticActiveSessionId(urlSession);
      loadSession(urlSession).finally(() => {
        setOptimisticActiveSessionId((current) =>
          current === urlSession ? null : current
        );
      });
      // Clean the URL so it doesn't re-trigger
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, isConnected, session, loadSession, setSearchParams]);

  const { data: agentSessions = [], isFetching: isFetchingSessions } = useQuery({
    queryKey: ['agent-sessions'],
    queryFn: async () => {
      const sessions = await maxxieApi.listSessions();
      writeSessionListCache(sessions);
      return sessions;
    },
    initialData: readSessionListCache,
    staleTime: 30_000,
    gcTime: 10 * 60_000,
    refetchInterval: 30_000,
  });

  const agentConversations: Conversation[] = agentSessions.map(s => ({
    id: s.session_id,
    title: s.title || `Chat (${s.model.split('/').pop()})`,
  }));

  useEffect(() => {
    const topSessions = agentSessions
      .map((sessionData) => sessionData.session_id)
      .filter((id) => id && id !== session?.session_id)
      .slice(0, 4);
    topSessions.forEach((id) => {
      prefetchSession(id);
    });
  }, [agentSessions, prefetchSession, session?.session_id]);

  // Sync global model selection with session
  useEffect(() => {
    if (activeModelId && session && session.model !== activeModelId) {
      switchModel(activeModelId);
    }
  }, [activeModelId, session, switchModel]);

  const handleNewChat = () => {
    setOptimisticActiveSessionId(null);
    newSession();
  };

  const handleSelectSession = useCallback((sessionId: string) => {
    setOptimisticActiveSessionId(sessionId);
    loadSession(sessionId).finally(() => {
      setOptimisticActiveSessionId((current) =>
        current === sessionId ? null : current
      );
    });
  }, [loadSession]);

  const handleDelete = async (idOrIds: string | string[]) => {
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    const prevSessions = queryClient.getQueryData<AgentSession[]>(['agent-sessions']) || [];
    const nextSessions = prevSessions.filter((sessionData) => !ids.includes(sessionData.session_id));

    queryClient.setQueryData(['agent-sessions'], nextSessions);
    writeSessionListCache(nextSessions);

    ids.forEach((id) => {
      prefetchedSessionsRef.current.delete(id);
      sessionStorage.removeItem(`maxxie_history_${id}`);
    });

    if (session?.session_id && ids.includes(session.session_id)) {
      closeSession();
      setOptimisticActiveSessionId(null);
    }

    try {
      await Promise.all(ids.map(id => maxxieApi.deleteSession(id)));
      queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
    } catch (e) {
      queryClient.setQueryData(['agent-sessions'], prevSessions);
      writeSessionListCache(prevSessions);
      console.error(e);
    }
  };

  const handleSend = async (text: string, fileUrls: string[], selectedSpeedMode: string) => {
    if ((!text.trim() && !fileUrls?.length) || isProcessing) return;
    sendMessage(text, fileUrls, selectedSpeedMode);
  };

  const handleRegenerate = async (assistantIndex: number) => {
    // Find the last user message before this assistant response
    const prevUserMsg = messages.slice(0, assistantIndex).reverse().find(m => m.type === 'user');
    if (prevUserMsg) {
      sendMessage(prevUserMsg.content);
    }
  };

  const handleEditMessage = async (messageIndex: number, newContent: string, regenerate: boolean) => {
    const msg = messages[messageIndex];
    if (!msg) return;

    if (regenerate) {
      sendMessage(newContent, msg.file_urls, speedMode);
    } else {
      editLocalMessage(msg.id, newContent);
    }
  };

  // Map AgentMessage to ChatMessage for ChatArea
  // Include ALL message types so thinking/tool calls render properly
  const mappedMessages = messages.map(m => ({
    role: (m.type === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
    content: m.content,
    file_urls: m.file_urls,
    timestamp: m.timestamp,
    // Pass through the original type so MessageBubble can render tool calls, thinking, etc.
    _agentType: m.type,
    _toolName: m.toolName,
    _toolArgs: m.toolArgs,
    _isStreaming: m.isStreaming,
    _sources: m.sources,
    _cached: m.cached,
  }));

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar
        conversations={agentConversations}
        activeId={optimisticActiveSessionId || session?.session_id || null}
        onSelect={handleSelectSession}
        onPrefetch={prefetchSession}
        onNewChat={handleNewChat}
        onDelete={handleDelete}
        loading={agentSessions.length === 0 && isFetchingSessions}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={setIsSidebarCollapsed}
      />

      <div className="flex-1 flex min-w-0">
        <div className="flex-1 flex flex-col min-w-0">
          <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-border">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">Maxxie.ai</span>
          </div>

          <ChatArea
            messages={mappedMessages}
            onSend={handleSend}
            onRegenerate={handleRegenerate}
            onEditMessage={handleEditMessage}
            isLoading={isProcessing}
            speedMode={speedMode}
            onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            onStop={stopMessage}
          />
        </div>

        {/* Artifact side panel */}
        <AnimatePresence mode="wait">
          {artifact.isVisible && <ArtifactPanel key="artifact-panel" />}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function Chat() {
  return (
    <ArtifactProvider>
      <ChatContent />
    </ArtifactProvider>
  );
}
