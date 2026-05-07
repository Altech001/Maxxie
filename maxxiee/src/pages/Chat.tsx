import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Menu } from 'lucide-react';
import { maxxieApi } from '@/api/maxxieAgent';
import Sidebar, { type Conversation } from '../components/chat/Sidebar';
import ChatArea from '../components/chat/ChatArea';
import { useMaxxieAgent } from '@/hooks/useMaxxieAgent';
import { useSearchParams } from 'react-router-dom';
import { useModel } from '@/providers/ModelProvider';
import { ArtifactProvider } from '@/providers/ArtifactProvider';
import { ArtifactPanel } from '@/components/chat/artifact';
import { AnimatePresence } from 'framer-motion';
import { useArtifact } from '@/hooks/use-artifact';

function ChatContent() {
  const { messages, isProcessing, isConnected, session, speedMode, sendMessage, newSession, loadSession, closeSession, switchModel } = useMaxxieAgent();
  const { activeModelId, setActiveModelId } = useModel();
  const { artifact } = useArtifact();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Auto-load session from URL query param (?session=xxx)
  useEffect(() => {
    const urlSession = searchParams.get('session');
    if (urlSession && isConnected && session?.session_id !== urlSession) {
      loadSession(urlSession);
      // Clean the URL so it doesn't re-trigger
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, isConnected, session, loadSession, setSearchParams]);

  const { data: agentSessions = [] } = useQuery({
    queryKey: ['agent-sessions'],
    queryFn: () => maxxieApi.listSessions(),
    refetchInterval: 5_000,
  });

  const agentConversations: Conversation[] = agentSessions.map(s => ({
    id: s.session_id,
    title: s.title || `Chat (${s.model.split('/').pop()})`,
  }));

  // Sync global model selection with session
  useEffect(() => {
    if (activeModelId && session && session.model !== activeModelId) {
      switchModel(activeModelId);
    }
  }, [activeModelId, session, switchModel]);

  const handleNewChat = () => {
    newSession();
  };

  const handleDelete = async (idOrIds: string | string[]) => {
    try {
      const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
      await Promise.all(ids.map(id => maxxieApi.deleteSession(id)));
      queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
      if (session?.session_id && ids.includes(session.session_id)) {
        closeSession();
      }
    } catch (e) {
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
  }));

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar
        conversations={agentConversations}
        activeId={session?.session_id || null}
        onSelect={loadSession}
        onNewChat={handleNewChat}
        onDelete={handleDelete}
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
            isLoading={isProcessing}
            speedMode={speedMode}
            onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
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
