import { type AgentModel } from '@/api/maxxieAgent';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useModel } from '@/providers/ModelProvider';
import { Brain, Check, ChevronDown, PanelLeft, PanelRightClose, PanelRightOpen, Wrench } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import ChatInput from './ChatInput';
import MessageBubble from './MessageBubble';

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
  onToggleSidebar?: () => void;
}

export default function ChatArea({ messages, onSend, onRegenerate, isLoading, renderMessage, models: propModels, activeModel: propActiveModel, onModelSelect: propOnModelSelect, speedMode = 'fast', onToggleSidebar }: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [showActivityPanel, setShowActivityPanel] = useState(true);

  const { models: ctxModels, activeModelId: ctxActiveModelId, setActiveModelId: ctxSetActiveModelId } = useModel();

  const finalModels = propModels || ctxModels || [];
  const finalActiveModelId = propActiveModel || ctxActiveModelId;
  const finalOnModelSelect = propOnModelSelect || ctxSetActiveModelId;
  const activeModelData = finalModels.find(m => m.id === finalActiveModelId) || finalModels[0];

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

      <div className="flex items-center justify-between px-4 py-2 shrink-0 bg-background/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="flex items-center gap-2">
          {onToggleSidebar && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={onToggleSidebar}
                    className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" align="start">
                  Toggle Sidebar
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}

          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <button
                data-testid="model-selector"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold group"
              >
                {activeModelData ? (
                  <>
                    <span className="text-muted-foreground group-hover:text-foreground transition-colors">{activeModelData.name}</span>
                  </>
                ) : (
                  <span>Select Model</span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/60 group-hover:text-muted-foreground ml-0.5 transition-colors" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={8} className="w-[260px] rounded shadow-2xl border-border/60 bg-background/98 backdrop-blur-xl p-1.5">
              <div className="max-h-[400px] overflow-y-auto custom-scrollbar space-y-0.5">
                {finalModels.map((model) => (
                  <DropdownMenuItem
                    key={model.id}
                    onClick={() => finalOnModelSelect(model.id)}
                    className={`rounded px-2.5 py-2.5 cursor-pointer flex items-center justify-between group transition-all duration-200 ${finalActiveModelId === model.id ? 'bg-primary/10 text-primary' : 'hover:bg-muted'}`}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">

                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold truncate leading-tight">{model.name}</span>
                        <span className="text-[10px] text-muted-foreground/70 truncate">Powered by {model.name.split(' ')[0]}</span>
                      </div>
                    </div>
                    {finalActiveModelId === model.id && (
                      <div className="flex items-center justify-center w-5 h-5 rounded-full bg-primary/20">
                        <Check className="w-3 h-3 text-primary" />
                      </div>
                    )}
                  </DropdownMenuItem>
                ))}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Activity Panel Toggle (Mobile/Small Desktop) */}
        {canShowPanel && (
          <div className="xl:hidden">
            <button
              onClick={() => setShowActivityPanel(!showActivityPanel)}
              className={`p-1.5 rounded-lg transition-colors ${showActivityPanel ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`}
            >
              <Brain className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="w-full max-w-3xl text-center mb-6">
            <h2 className="text-[22px] font-bold text-foreground flex items-center justify-center gap-2"> </h2>
          </div>
          <div className="w-full max-w-3xl">
            <ChatInput onSend={onSend} isLoading={isLoading} emptyState />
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
                          No activity yet.
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            )}
          </div>

          <ChatInput onSend={onSend} isLoading={isLoading} />
        </>
      )}
    </div>
  );
}
