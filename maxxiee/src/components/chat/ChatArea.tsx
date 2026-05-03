import React, { useRef, useEffect, useMemo, useState } from 'react';
import { ShieldCheck, PanelRightClose, PanelRightOpen, Brain, Wrench } from 'lucide-react';
import MessageBubble, { type ChatMessage } from './MessageBubble';
import ChatInput from './ChatInput';
import { type AgentModel } from '@/api/maxxieAgent';

interface ChatAreaProps {
  messages: any[];
  onSend: (text: string, fileUrls: string[], speedMode: string) => void;
  onRegenerate?: (index: number) => void;
  isLoading: boolean;
  renderMessage?: (msg: any, i: number) => React.ReactNode;
  models?: AgentModel[];
  activeModel?: string;
  onModelSelect?: (modelId: string) => void;
  speedMode?: 'fast' | 'reasoning';
}

export default function ChatArea({ messages, onSend, onRegenerate, isLoading, renderMessage, models, activeModel, onModelSelect, speedMode = 'fast' }: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showActivityPanel, setShowActivityPanel] = useState(true);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const activityEvents = useMemo(
    () => speedMode === 'fast'
      ? []
      : messages.filter((m) => m?._agentType === 'thinking' || m?._agentType === 'tool_call' || m?._agentType === 'tool_result'),
    [messages, speedMode]
  );

  const hasActivity = activityEvents.length > 0 || isLoading;
  const isEmpty = messages.length === 0 && !isLoading;
  const canShowPanel = !isEmpty && speedMode !== 'fast';

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {!isEmpty && (
        <div className="flex items-center justify-center gap-2 py-2.5 bg-card shrink-0 border-b border-border/60">
          <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Zero data retention for this chat.</span>
        </div>
      )}

      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="w-full max-w-4xl text-center mb-6">
            <h2 className="text-[22px] font-bold text-foreground flex items-center justify-center gap-2"> </h2>
          </div>
          <div className="w-full max-w-xl">
            <ChatInput onSend={onSend} isLoading={isLoading} emptyState models={models} activeModel={activeModel} onModelSelect={onModelSelect} />
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 flex min-h-0">
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
                {messages.map((msg, i) =>
                  renderMessage ? renderMessage(msg, i) : (
                    <MessageBubble
                      key={i}
                      message={msg}
                      onRegenerate={msg.role === 'assistant' ? () => onRegenerate?.(i) : undefined}
                      models={models}
                      activeModel={activeModel}
                      onModelSelect={onModelSelect}
                    />
                  )
                )}

                {isLoading && speedMode !== 'fast' && (
                  <div className="flex items-center gap-2 ml-1 opacity-50">
                    <span className="text-sm font-mono tracking-wide text-muted-foreground animate-pulse">...</span>
                    <span className="text-xs text-muted-foreground">Thinking...</span>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>
            </div>

            {canShowPanel && (
              <aside className={`${showActivityPanel ? 'w-[270px]' : 'w-[44px]'} transition-all duration-200 border-l border-border/70 bg-muted/20 shrink-0 hidden xl:flex flex-col`}>
                <div className="h-10 px-2.5 border-b border-border/60 flex items-center justify-between">
                  {showActivityPanel ? (
                    <>
                      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Activity</span>
                      <button
                        onClick={() => setShowActivityPanel(false)}
                        className="p-1 rounded hover:bg-muted text-muted-foreground"
                        title="Collapse activity panel"
                      >
                        <PanelRightClose className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setShowActivityPanel(true)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground mx-auto"
                      title="Expand activity panel"
                    >
                      <PanelRightOpen className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {showActivityPanel && (
                  <div className="p-2 space-y-2 overflow-y-auto custom-scrollbar">
                    {activityEvents.slice(-20).map((event, idx) => {
                      const type = event?._agentType;
                      const label = type === 'thinking'
                        ? (event.content || 'Thinking')
                        : type === 'tool_call'
                          ? `Running ${event?._toolName || 'tool'}`
                          : `${event?._toolName || 'Tool'} completed`;

                      return (
                        <div key={`${type}-${idx}`} className="rounded-md border border-border/70 bg-background/70 px-2.5 py-2 text-[11px] opacity-80">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            {type === 'thinking' ? <Brain className="w-3 h-3" /> : <Wrench className="w-3 h-3" />}
                            <span className="truncate">{label}</span>
                          </div>
                        </div>
                      );
                    })}
                    {!hasActivity && (
                      <div className="rounded-md border border-border/70 bg-background/70 px-2.5 py-2 text-[11px] opacity-80">
                        <div className="text-muted-foreground">
                          {speedMode === 'fast'
                            ? 'Fast mode: internal steps are hidden.'
                            : 'No activity yet.'}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>

          <ChatInput onSend={onSend} isLoading={isLoading} models={models} activeModel={activeModel} onModelSelect={onModelSelect} />
        </>
      )}
    </div>
  );
}
