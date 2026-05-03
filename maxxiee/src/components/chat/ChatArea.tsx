import React, { useRef, useEffect } from 'react';
import { ShieldCheck, Loader2, Ellipsis } from 'lucide-react';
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
}

export default function ChatArea({ messages, onSend, onRegenerate, isLoading, renderMessage, models, activeModel, onModelSelect }: ChatAreaProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const isEmpty = messages.length === 0 && !isLoading;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">

      {/* Active chat: privacy banner at top */}
      {!isEmpty && (
        <div className="flex items-center justify-center gap-2 py-2.5 bg-card shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs text-muted-foreground">
            Zero data retention for this chat.{' '}
            <span className="underline cursor-pointer text-rose-500 font-medium">Learn more</span>
          </span>
        </div>
      )}

      {/* EMPTY STATE — centered layout */}
      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="w-full max-w-4xl text-center mb-6">
            <h2 className="text-[22px] font-bold text-foreground flex items-center justify-center gap-2">
              {' '}
            </h2>
          </div>
          {/* Input centered in empty state */}
          <div className="w-full max-w-xl">
            <ChatInput onSend={onSend} isLoading={isLoading} emptyState models={models} activeModel={activeModel} onModelSelect={onModelSelect} />
          </div>
        </div>
      ) : (
        <>
          {/* Messages */}
          <div className="flex-1 overflow-y-auto">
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

              {isLoading && (
                <div className="flex items-center gap-2 ml-1">
                  <Ellipsis className="w-4 h-4 animate-ping text-primary" />
                  {/* <span className="text-sm text-muted-foreground">Thinking...</span> */}
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Input at bottom */}
          <ChatInput onSend={onSend} isLoading={isLoading} models={models} activeModel={activeModel} onModelSelect={onModelSelect} />
        </>
      )}
    </div>
  );
}
