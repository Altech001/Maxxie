import React, { useRef, useEffect, useState } from 'react';
import { Menu, Terminal, Cpu, HardDrive, FileText, Download, ChevronDown, Send, Trash2, FolderOpen, Package, Loader2, Eye, X, Copy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { maxxieApi, type AgentModel, type Artifact, type FilePreview as FilePreviewType } from '@/api/maxxieAgent';
import { useMaxxieAgent, type AgentMessage } from '@/hooks/useMaxxieAgent';
import Sidebar, { type Conversation } from '@/components/chat/Sidebar';
import ChatInput from '@/components/chat/ChatInput';
import ChatArea from '@/components/chat/ChatArea';
import { useModel, ModelIcon } from '@/providers/ModelProvider';

// ─── Tool icons ─────────────────────────────────────────────────────────────

const TOOL_ICONS: Record<string, string> = {
  execute_command: '⚡', read_file: '📖', write_file: '📝', edit_file: '✏️',
  list_directory: '📁', search_files: '🔍', web_search: '🌐', web_fetch: '🌐',
  sandbox_exec: '🔒', sandbox_install: '📦', sandbox_python: '🐍',
  vision_analyze: '👁️', tree: '🌳',
};

// ─── File Preview Dialog ────────────────────────────────────────────────────

function FilePreviewDialog({ path, open, onClose }: { path: string; open: boolean; onClose: () => void }) {
  const [preview, setPreview] = useState<FilePreviewType | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open && path) {
      setLoading(true);
      maxxieApi.previewFile(path).then(setPreview).catch(() => toast.error('Failed to load file')).finally(() => setLoading(false));
    }
  }, [open, path]);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-mono">
            <FileText className="w-4 h-4" /> {path.split('/').pop()}
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto">
          {loading && <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>}
          {preview && preview.mime?.startsWith('image/') && (
            <img src={`data:${preview.mime};base64,${preview.content}`} alt="" className="max-w-full rounded-lg" />
          )}
          {preview && !preview.mime?.startsWith('image/') && (
            <pre className="text-xs font-mono bg-muted rounded-lg p-4 overflow-x-auto whitespace-pre-wrap max-h-[55vh]">{preview.content}</pre>
          )}
        </div>
        {preview && (
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="text-[11px] text-muted-foreground">{preview.mime} · {(preview.size / 1024).toFixed(1)} KB</span>
            <a href={maxxieApi.downloadUrl(path)} className="text-xs text-primary hover:underline flex items-center gap-1">
              <Download className="w-3 h-3" /> Download
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Artifacts Panel ────────────────────────────────────────────────────────

function ArtifactsPanel({ sessionId }: { sessionId: string | undefined }) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId) {
      maxxieApi.listArtifacts(sessionId).then(r => setArtifacts(r.artifacts)).catch(() => { });
    }
  }, [sessionId]);

  if (artifacts.length === 0) return <p className="text-xs text-muted-foreground px-3 py-2">No artifacts yet. Ask the agent to generate files.</p>;

  return (
    <>
      <div className="space-y-1 px-1">
        {artifacts.map((a, i) => (
          <div key={i} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted/50 transition-colors group cursor-pointer" onClick={() => setPreviewPath(a.path)}>
            <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-[12px] truncate flex-1">{a.name}</span>
            <span className="text-[10px] text-muted-foreground">{(a.size / 1024).toFixed(1)}K</span>
            <Eye className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ))}
      </div>
      {previewPath && <FilePreviewDialog path={previewPath} open={!!previewPath} onClose={() => setPreviewPath(null)} />}
    </>
  );
}

// ─── Message renderer ───────────────────────────────────────────────────────

function AgentMessageBubble({ msg }: { msg: AgentMessage }) {
  const [toolOpen, setToolOpen] = useState(false);

  if (msg.type === 'thinking' || msg.type === 'retrieval') {
    return (
      <div className="flex items-center gap-2 py-2 px-1">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
        <span className="text-xs text-muted-foreground">
          {msg.type === 'retrieval' ? msg.content || 'Retrieving sources...' : 'Maxxie is thinking...'}
        </span>
      </div>
    );
  }

  if (msg.type === 'info') {
    return (
      <div className="bg-accent/40 border border-border/50 rounded-lg px-3 py-2 text-xs font-mono text-muted-foreground whitespace-pre-wrap">
        {msg.content}
      </div>
    );
  }

  if (msg.type === 'user') {
    return (
      <div className="flex flex-col items-stretch gap-1">
        {(msg.file_urls?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-2 mb-1">
            {msg.file_urls!.map((url, i) => {
              const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(url) || url.includes('image');
              return (
                <div key={i} className="rounded-xl bg-accent/60 p-3 flex items-center gap-3 max-w-xs">
                  {isImage ? (
                    <img src={url} alt="" className="w-12 h-12 rounded-lg object-cover" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                      <FileText className="w-5 h-5 text-muted-foreground" />
                    </div>
                  )}
                  <span className="text-xs text-muted-foreground truncate">Attached file</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="relative group bg-muted/50 border border-border/60 rounded-xl px-5 py-3">
          <p className="text-sm font-medium text-foreground leading-relaxed">{msg.content}</p>
          <button onClick={() => { navigator.clipboard.writeText(msg.content); toast.success('Copied'); }}
            className="absolute top-2 right-2 p-1 rounded-md hover:bg-muted transition-colors text-muted-foreground opacity-0 group-hover:opacity-100">
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (msg.type === 'tool_call') {
    const icon = TOOL_ICONS[msg.toolName || ''] || '🔧';
    return (
      <div className="border border-border rounded-lg overflow-hidden text-xs font-mono">
        <button onClick={() => setToolOpen(!toolOpen)}
          className="w-full flex items-center gap-2 px-3 py-2 bg-amber-500/5 hover:bg-amber-500/10 transition-colors text-amber-600 font-semibold">
          <span>{icon}</span> {msg.toolName}
          <ChevronDown className={`w-3 h-3 ml-auto transition-transform ${toolOpen ? 'rotate-180' : ''}`} />
        </button>
        {toolOpen && msg.toolArgs && (
          <pre className="px-3 py-2 bg-muted/30 text-muted-foreground border-t border-border max-h-24 overflow-auto">
            {JSON.stringify(msg.toolArgs, null, 2)}
          </pre>
        )}
      </div>
    );
  }

  if (msg.type === 'tool_result') {
    const preview = msg.content.length > 600 ? msg.content.slice(0, 300) + '\n...\n' + msg.content.slice(-200) : msg.content;
    return (
      <div className="border border-border rounded-lg overflow-hidden text-xs font-mono">
        <div className="px-3 py-1.5 bg-emerald-500/5 text-emerald-600 font-semibold flex items-center gap-1.5">
          ✓ {msg.toolName} result
        </div>
        <pre className="px-3 py-2 bg-muted/20 text-muted-foreground max-h-48 overflow-auto whitespace-pre-wrap">{preview}</pre>
      </div>
    );
  }

  // Assistant text
  return (
    <div className="max-w-[95%]">
      <div className="flex items-center gap-1.5 mb-1">
        <Terminal className="w-3 h-3 text-muted-foreground" />
        <span className="text-[11px] font-medium text-muted-foreground">Maxxie Agent</span>
      </div>
      <div className="px-0.5">
        <ReactMarkdown className="text-sm prose prose-sm prose-slate max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-code:text-primary prose-pre:bg-muted"
          components={{
            code: ({ inline, className, children, ...props }: any) => {
              const match = /language-(\w+)/.exec(className || '');
              return !inline && match ? (
                <div className="my-3">
                  <div className="flex items-center justify-between bg-muted border border-border rounded-t-lg px-3 py-1.5">
                    <span className="text-xs text-muted-foreground">{match[1]}</span>
                    <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => { navigator.clipboard.writeText(String(children).replace(/\n$/, '')); toast.success('Code copied'); }}>
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                  <pre className="bg-muted rounded-b-lg p-3 overflow-x-auto border border-t-0 border-border"><code className={className} {...props}>{children}</code></pre>
                </div>
              ) : <code className="px-1.5 py-0.5 rounded-md bg-muted text-xs font-mono">{children}</code>;
            },
            p: ({ children }: any) => <p className="my-2 leading-relaxed">{children}</p>,
            ul: ({ children }: any) => <ul className="my-2 ml-4 list-disc space-y-1">{children}</ul>,
            ol: ({ children }: any) => <ol className="my-2 ml-4 list-decimal space-y-1">{children}</ol>,
          }}
        >
          {msg.content}
        </ReactMarkdown>
      </div>
      <div className="flex items-center gap-0.5 mt-1">
        <button onClick={() => { navigator.clipboard.writeText(msg.content); toast.success('Copied'); }}
          className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
          <Copy className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─── Agent Page ─────────────────────────────────────────────────────────────

export default function Agent() {
  const { messages, isConnected, isProcessing, session, tokens, speedMode, sendMessage, clearChat, switchModel, newSession, loadSession, closeSession, stopMessage } = useMaxxieAgent();
  const { models, activeModelId, setActiveModelId } = useModel();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: agentSessions = [] } = useQuery({
    queryKey: ['agent-sessions'],
    queryFn: () => maxxieApi.listSessions(),
    refetchInterval: 60_000,
  });

  const agentConversations: Conversation[] = agentSessions.map(s => ({
    id: s.session_id,
    title: s.title || `Agent (${s.model.split('/').pop()})`,
  }));

  // Sync global model selection with session
  useEffect(() => {
    if (activeModelId && session && session.model !== activeModelId) {
      switchModel(activeModelId);
    }
  }, [activeModelId, session, switchModel]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = (textToSend: string, fileUrls: string[], selectedSpeedMode: string) => {
    if ((!textToSend.trim() && !fileUrls?.length) || isProcessing) return;
    sendMessage(textToSend.trim(), fileUrls, selectedSpeedMode);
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

  const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar conversations={agentConversations} activeId={session?.session_id || null} onSelect={(id) => loadSession(id)} onNewChat={() => newSession()} onDelete={handleDelete} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border shrink-0">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-1.5 rounded-lg hover:bg-muted transition-colors">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold">Agent Mode</span>
          </div>
          <div className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-red-400'}`} />
          <span className="text-[11px] text-muted-foreground">{isConnected ? 'Connected' : 'Disconnected'}</span>

          {/* Model switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="ml-auto flex items-center gap-1.5 text-xs font-medium text-foreground border border-border rounded-lg px-2.5 py-1.5 hover:bg-muted transition-colors">
                <ModelIcon name={session?.model?.split('/').pop() || ''} />
                {session?.model?.split('/').pop() || 'Select model'}
                <ChevronDown className="w-3 h-3 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 max-h-80 overflow-auto rounded-xl shadow-lg p-1.5">
              <DropdownMenuLabel className="text-[11px] text-muted-foreground px-3 py-1.5">Switch model</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {models.map((m) => (
                <DropdownMenuItem key={m.id} onClick={() => setActiveModelId(m.id)}
                  className={`rounded-lg px-3 py-2 text-[12px] cursor-pointer ${activeModelId === m.id ? 'bg-muted font-medium' : ''}`}>
                  <div className="flex items-center gap-3 w-full">
                    <ModelIcon name={m.name} />
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{m.name}</span>
                      <span className="text-[10px] text-muted-foreground">{m.provider} · {m.category}</span>
                    </div>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Stats */}
          <div className="hidden md:flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>↑{tokens.input.toLocaleString()}</span>
            <span>↓{tokens.output.toLocaleString()}</span>
            <span>⚡{tokens.calls}</span>
          </div>

          {/* Actions */}
          <button onClick={clearChat} title="Clear" className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Chat area */}
          <ChatArea
            messages={messages}
            onSend={(text, fileUrls, selectedSpeedMode) => handleSend(text, fileUrls, selectedSpeedMode)}
            isLoading={isProcessing}
            renderMessage={(msg) => <AgentMessageBubble key={msg.id} msg={msg} />}
            speedMode={speedMode}
            onStop={stopMessage}
          />

          {/* Right sidebar: Sandbox + Artifacts (desktop only) */}
          <div className="hidden lg:flex flex-col w-[240px] border-l border-border shrink-0 overflow-hidden bg-card/50">
            <div className="px-3 pt-3 pb-2">
              <h3 className="text-[11px] font-semibold text-muted-foreground tracking-wider uppercase">Sandbox</h3>
            </div>
            <div className="px-3 space-y-1.5 text-[11px] font-mono text-muted-foreground">
              <div className="flex items-center gap-1.5"><HardDrive className="w-3 h-3" /> {session?.sandbox_dir?.split('/').pop() || '—'}</div>
              <div className="flex items-center gap-1.5"><FolderOpen className="w-3 h-3" /> {session?.workspace?.split('/').pop() || '—'}</div>
            </div>

            <div className="px-3 pt-4 pb-2">
              <h3 className="text-[11px] font-semibold text-muted-foreground tracking-wider uppercase">Artifacts</h3>
            </div>
            <ScrollArea className="flex-1 px-1">
              <ArtifactsPanel sessionId={session?.session_id} />
            </ScrollArea>
          </div>
        </div>
      </div>
    </div>
  );
}
