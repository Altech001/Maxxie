import { Button } from '@/components/ui/button';
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { useArtifact } from '@/hooks/use-artifact';
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  Copy,
  File as FileIcon,
  FileText,
  Folder, FolderOpen,
  Globe,
  Info, Maximize2,
  Pencil,
  RefreshCw,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Volume2, VolumeX,
  Wrench,
  Check, X, Send, Download
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { toast } from 'sonner';

import {
  dedupeSources,
  extractReferencesFromText,
  sourceDomain,
  type SourceReference,
} from '@/lib/sources';
import { useModel } from '@/providers/ModelProvider';

// ─── Tool call icons ────────────────────────────────────────────────────────

const TOOL_ICONS: Record<string, string> = {
  execute_command: '⚡', read_file: '📖', write_file: '📝', edit_file: '✏️',
  list_directory: '📁', search_files: '🔍', web_search: '🌐', web_fetch: '🌐',
  sandbox_exec: '🔒', sandbox_install: '📦', sandbox_python: '🐍',
  vision_analyze: '👁️', tree: '🌳',
};

// console.log(speechSynthesis.getVoices())

// ─── Thinking Accordion (Claude-style) ──────────────────────────────────────

function ThinkingAccordion({ content, isLive }: { content: string; isLive?: boolean }) {
  const [isOpen, setIsOpen] = useState(isLive || false);
  const lines = content.split('\n').filter(l => l.trim()).length;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <button className="flex items-center gap-2 py-2 px-3 rounded border border-border bg-muted/30 hover:bg-muted/50 transition-all w-full group opacity-80">
          <div className="flex items-center gap-2 flex-1">
            {isLive ? (
              <span className="text-[12px] font-mono text-muted-foreground animate-pulse">...</span>
            ) : (
              <Brain className="w-3.5 h-3.5 text-muted-foreground" />
            )}
            <span className="text-xs font-medium text-foreground/80">
              {isLive ? 'Thinking...' : `Thought for a moment`}
            </span>
            {!isLive && (
              <span className="text-[10px] text-muted-foreground ml-1">{lines} step{lines !== 1 ? 's' : ''}</span>
            )}
          </div>
          <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-1 ml-3 pl-3 border-l-2 border-border py-2 space-y-1 opacity-80">
          {content.split('\n').filter(l => l.trim()).map((line, i) => (
            <p key={i} className="text-xs text-muted-foreground leading-relaxed font-mono">
              {line}
            </p>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

// ─── Tool Call Bubble ───────────────────────────────────────────────────────

function ToolCallBubble({ name, args }: { name: string; args?: Record<string, unknown> }) {
  const [isOpen, setIsOpen] = useState(false);
  const icon = TOOL_ICONS[name] || '🔧';

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <button className="flex items-center gap-2 py-2 px-3 rounded border border-border bg-muted/20 hover:bg-muted/40 transition-all w-full group opacity-80">
          <span>{icon}</span>
          <Wrench className="w-3 h-3 text-muted-foreground" />
          <span className="text-xs font-medium text-foreground/80">{name}</span>
          <div className="flex-1" />
          <span className="text-[11px] font-mono text-muted-foreground animate-pulse">...</span>
          {args && (
            <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
          )}
        </button>
      </CollapsibleTrigger>
      {args && (
        <CollapsibleContent>
          <pre className="mt-1 p-3 rounded-lg bg-muted/50 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-32 border border-border">
            {JSON.stringify(args, null, 2)}
          </pre>
        </CollapsibleContent>
      )}
    </Collapsible>
  );
}

// ─── Tool Result Bubble ─────────────────────────────────────────────────────

function ToolResultBubble({
  name,
  result,
  sources,
  onOpenSourcesArtifact,
}: {
  name: string;
  result: string;
  sources?: SourceReference[];
  onOpenSourcesArtifact?: (sources: SourceReference[]) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const preview = result.length > 200 ? result.slice(0, 150) + '...' : result;
  const isLong = result.length > 200;

  return (
    <div>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <button className="flex items-center gap-2 py-1.5 px-3 rounded border border-border bg-muted/20 hover:bg-muted/40 transition-all w-full opacity-80">
            <CheckCircle2 className="w-3 h-3 text-muted-foreground" />
            <span className="text-xs font-medium text-foreground/80">{name || 'Tool'} completed</span>
            <div className="flex-1" />
            {isLong && (
              <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            )}
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <pre className="mt-1 p-3 rounded-lg bg-muted/30 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-48 whitespace-pre-wrap border border-border">
            {result}
          </pre>
        </CollapsibleContent>
        {!isOpen && isLong && (
          <pre className="px-3 py-1.5 text-[10px] font-mono text-muted-foreground/60 truncate">
            {preview}
          </pre>
        )}
      </Collapsible>

      {sources && sources.length > 0 && (
        <SourceCards
          onOpenArtifact={onOpenSourcesArtifact}
          sources={sources}
        />
      )}
    </div>
  );
}

// ─── Info Bubble ────────────────────────────────────────────────────────────

function InfoBubble({ content }: { content: string }) {
  return (
    <div className="flex items-start gap-2 py-2 px-3 rounded bg-accent/40">
      <Info className="w-3.5 h-3.5 text-muted-foreground mt-0.5 shrink-0" />
      <span className="text-xs text-muted-foreground whitespace-pre-wrap">{content}</span>
    </div>
  );
}

function SourceCards({
  sources,
  onOpenArtifact,
}: {
  sources: SourceReference[];
  onOpenArtifact?: (sources: SourceReference[]) => void;
}) {
  return (
    <div className="mt-3 rounded-xl border border-border/60 p-2">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold  text-muted-foreground">
          Sources
        </span>
        {onOpenArtifact && (
          <button
            className="text-[11px] text-primary hover:underline"
            onClick={() => onOpenArtifact(sources)}
            type="button"
          >
            Open in artifact
          </button>
        )}
      </div>
      <div className="space-y-2">
        {sources.map((source, index) => (
          <a
            className="block rounded-md border border-primary/20 bg-background/70 px-2.5 py-2 hover:bg-background"
            href={source.url}
            key={`${source.url}-${index}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            <div className="line-clamp-1 text-[12px] font-medium text-foreground">
              {source.title}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
              <Globe className="h-3 w-3" />
              <span>{sourceDomain(source.url)}</span>
            </div>
            {source.snippet && (
              <p className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">
                {source.snippet}
              </p>
            )}
          </a>
        ))}
      </div>
    </div>
  );
}

// ─── Directory Preview ──────────────────────────────────────────────────────

function DirectoryPreview({ path, itemsStr }: { path: string; itemsStr: string }) {
  const itemsRegex = /(📁|📄)\s+([^\(]+?)\s+(\([^)]+\))/g;
  const items: { type: string; name: string; meta: string }[] = [];
  let match;
  while ((match = itemsRegex.exec(itemsStr)) !== null) {
    items.push({ type: match[1] === '📁' ? 'folder' : 'file', name: match[2].trim(), meta: match[3] });
  }

  return (
    <div className="my-3 border border-border rounded-lg overflow-hidden bg-background">
      <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 border-b border-border text-xs font-medium text-foreground">
        <FolderOpen className="w-4 h-4 text-blue-400" />
        <span className="truncate" title={path}>{path}</span>
      </div>
      <div className="p-2 space-y-0.5">
        {items.length === 0 && <div className="text-xs text-muted-foreground px-2 py-1">Empty directory</div>}
        {items.map((item, i) => (
          <div key={i} className="flex items-center justify-between px-2 py-1.5 hover:bg-muted/50 rounded-md group">
            <div className="flex items-center gap-2">
              {item.type === 'folder' ? (
                <Folder className="w-4 h-4 text-blue-400 fill-blue-400/20" />
              ) : (
                <FileIcon className="w-4 h-4 text-muted-foreground" />
              )}
              <span className="text-sm text-foreground">{item.name}</span>
            </div>
            <span className="text-xs text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">{item.meta}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── File Preview (URL) ─────────────────────────────────────────────────────

function FilePreview({ url }: { url: string }) {
  const isPDF = url?.toLowerCase().includes('.pdf') || url?.toLowerCase().includes('pdf');
  const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(url) || url?.includes('image');

  const handleFileClick = () => {
    if (isImage || isPDF) {
      window.open(url, '_blank');
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = url.split('/').pop() || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  return (
    <div onClick={handleFileClick} className="rounded-xl bg-accent/60 p-3 flex items-center gap-3 max-w-xs cursor-pointer hover:opacity-80 transition-opacity" title="Click to view or download">
      {isImage ? (
        <img src={url} alt="" className="w-12 h-12 rounded-lg object-cover" />
      ) : (
        <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center relative shadow-sm">
          <FileText className="w-5 h-5 text-muted-foreground" />
          {isPDF && <span className="absolute -bottom-1 -right-1 bg-red-500 text-white text-[8px] font-bold px-1 py-0.5 rounded">PDF</span>}
        </div>
      )}
      <span className="text-xs font-medium text-foreground truncate hover:underline">Attached file</span>
    </div>
  );
}

// ─── Assistant Image ────────────────────────────────────────────────────────

function AssistantImage({ url }: { url: string }) {
  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const a = document.createElement('a');
    a.href = url;
    a.download = url.split('/').pop() || 'generated_image';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="relative group rounded-xl overflow-hidden max-w-sm border border-border shadow-sm my-1">
      <img src={url} alt="Generated image" className="w-full h-auto object-cover" />
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={handleDownload}
          className="p-1.5 bg-background/80 hover:bg-background backdrop-blur rounded-md shadow-sm border border-border/50 text-foreground transition-colors"
          title="Download image"
        >
          <Download className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Content Parser ─────────────────────────────────────────────────────────

function parseMessageContent(content: string) {
  const parts: { type: string; content: string; title?: string; itemsStr?: string; parsedJson?: any }[] = [];
  const tokenRegex = /(<(think|thought)>([\s\S]*?)<\/\2>)|(<tool_call>\s*([\s\S]*?)(?:<\/tool_call>|$))|(<tool_result>\s*([\s\S]*?)(?:<\/tool_result>|$))|(^Directory:\s+(\S+)((?:\s*(?:📁|📄)\s+.*?(?:\(\d+\s+items\)|\([\d.]+\s+[A-Z]+\)))+))|(^Exit code:\s+\d+[\s\S]*?(?=\n\n|$))/gm;

  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: content.substring(lastIndex, match.index) });
    }
    if (match[1]) {
      parts.push({ type: 'thought', content: match[3], title: 'Thinking Process' });
    } else if (match[4]) {
      let parsedJson = null;
      let toolName = 'tool';
      try {
        parsedJson = JSON.parse(match[5].trim());
        toolName = parsedJson.name || 'tool';
      } catch (e) {
        // Handle partial/streaming JSON
      }
      parts.push({ type: 'tool_call', content: match[5], title: toolName, parsedJson });
    } else if (match[6]) {
      parts.push({ type: 'tool_result', content: match[7].trim() });
    } else if (match[8]) {
      parts.push({ type: 'directory', title: match[9], itemsStr: match[10], content: match[0] });
    } else if (match[11]) {
      parts.push({ type: 'execution', content: match[11].trim(), title: 'Execution Log' });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', content: content.substring(lastIndex) });
  }

  return parts;
}

// ─── Markdown Renderer ──────────────────────────────────────────────────────

function MarkdownContent({ content }: { content: string }) {
  let artifactCtx: ReturnType<typeof useArtifact> | null = null;
  try { artifactCtx = useArtifact(); } catch { /* ArtifactProvider may not be present */ }

  const openInCanvas = useCallback((code: string, lang: string) => {
    if (!artifactCtx) return;
    artifactCtx.setArtifact({
      documentId: `code-${Date.now()}`,
      title: `${lang.charAt(0).toUpperCase() + lang.slice(1)} Code`,
      kind: 'code',
      content: code,
      isVisible: true,
      status: 'idle',
      boundingBox: { top: 0, left: 0, width: 0, height: 0 },
    });
  }, [artifactCtx]);

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      className="text-sm prose prose-sm prose-slate dark:prose-invert max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-code:text-primary prose-pre:bg-muted"
      components={{
        code: ({ className, children, node, ...props }: any) => {
          const match = /language-(\w+)/.exec(className || '');
          const isBlock = String(children).includes('\n');
          if (isBlock && match) {
            const codeStr = String(children).replace(/\n$/, '');
            return (
              <div className="my-3 group/code">
                <div className="flex items-center justify-between bg-zinc-900 dark:bg-zinc-800 rounded-t-lg px-4 py-2">
                  <span className="text-[11px] font-medium text-zinc-400">{match[1]}</span>
                  <div className="flex items-center gap-1">
                    {artifactCtx && (
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-zinc-500 hover:text-zinc-300" title="Open in Canvas" onClick={() => openInCanvas(codeStr, match[1])}>
                        <Maximize2 className="h-3 w-3" />
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-6 w-6 text-zinc-500 hover:text-zinc-300" onClick={() => {
                      navigator.clipboard.writeText(codeStr);
                      toast.success('Code copied');
                    }}>
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
                <pre className="bg-zinc-950 dark:bg-zinc-900 rounded-b-lg p-4 overflow-x-auto text-[13px] leading-relaxed">
                  <code className={`${className} text-zinc-100`} {...props}>{children}</code>
                </pre>
              </div>
            );
          }
          if (isBlock) {
            return (
              <pre className="my-3 bg-muted rounded-lg p-4 overflow-x-auto">
                <code className="text-[13px] font-mono" {...props}>{children}</code>
              </pre>
            );
          }
          return <code className="px-1.5 py-0.5 rounded-md bg-muted/80 text-[13px] font-mono text-primary/90 border border-border/50">{children}</code>;
        },
        a: ({ children, ...props }: any) => (
          <a {...props} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline underline-offset-2">{children}</a>
        ),
        p: ({ children }: any) => <p className="my-2.5 leading-[1.75] text-foreground/90">{children}</p>,
        ul: ({ children }: any) => <ul className="my-2.5 ml-1 space-y-1.5 list-none">{children}</ul>,
        ol: ({ children }: any) => <ol className="my-2.5 ml-5 list-decimal space-y-1.5">{children}</ol>,
        li: ({ children, ordered, ...props }: any) => (
          <li className="leading-relaxed flex gap-2" {...props}>
            {!ordered && <span className="text-primary mt-1.5 shrink-0">•</span>}
            <span>{children}</span>
          </li>
        ),
        h1: ({ children }: any) => <h1 className="text-lg font-bold mt-6 mb-3 text-foreground border-b border-border pb-2">{children}</h1>,
        h2: ({ children }: any) => <h2 className="text-base font-bold mt-5 mb-2 text-foreground">{children}</h2>,
        h3: ({ children }: any) => <h3 className="text-sm font-bold mt-4 mb-1.5 text-foreground">{children}</h3>,
        blockquote: ({ children }: any) => (
          <blockquote className="border-l-3 border-primary/30 pl-4 my-3 text-muted-foreground italic bg-muted/30 rounded-r-lg py-2 pr-3">{children}</blockquote>
        ),
        table: ({ children }: any) => (
          <div className="overflow-x-auto my-4 rounded-lg border border-border">
            <table className="min-w-full">{children}</table>
          </div>
        ),
        thead: ({ children }: any) => <thead className="bg-muted/70">{children}</thead>,
        th: ({ children }: any) => <th className="px-4 py-2.5 text-left text-xs font-semibold text-foreground border-b border-border">{children}</th>,
        td: ({ children }: any) => <td className="px-4 py-2.5 text-xs border-b border-border/50">{children}</td>,
        hr: () => <hr className="my-6 border-border" />,
        strong: ({ children }: any) => <strong className="font-semibold text-foreground">{children}</strong>,
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  file_urls?: string[];
  timestamp?: string;
  // Extended agent types
  _agentType?: string;
  _toolName?: string;
  _toolArgs?: Record<string, unknown>;
  _isStreaming?: boolean;
  _sources?: SourceReference[];
  _cached?: boolean;
}

interface MessageBubbleProps {
  message: ChatMessage;
  onRegenerate?: () => void;
  onEditMessage?: (originalMessage: ChatMessage, newContent: string, regenerate: boolean) => void;
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function MessageBubble({ message, onRegenerate, onEditMessage }: MessageBubbleProps) {
  const { models, activeModelId, setActiveModelId } = useModel();
  let artifactCtx: ReturnType<typeof useArtifact> | null = null;
  try { artifactCtx = useArtifact(); } catch { /* ArtifactProvider may not be present */ }

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.content);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const isUser = message.role === 'user';
  const agentType = message._agentType || message.role;
  const modelName = models.find(m => m.id === activeModelId)?.name || '';
  const inlineSources = message._agentType === 'assistant'
    ? extractReferencesFromText(message.content, 8)
    : [];
  const references = dedupeSources([...(message._sources || []), ...inlineSources], 10);

  const openSourcesArtifact = useCallback((sources: SourceReference[]) => {
    if (!artifactCtx || !sources.length) return;
    const markdown = sources
      .map((source, index) => {
        const snippet = source.snippet ? `\n\n${source.snippet}` : '';
        return `### ${index + 1}. ${source.title}\n- URL: ${source.url}\n- Domain: ${sourceDomain(source.url)}${snippet}`;
      })
      .join('\n\n');

    artifactCtx.setArtifact({
      documentId: `sources-${Date.now()}`,
      title: 'Retrieved Sources',
      kind: 'text',
      content: markdown,
      isVisible: true,
      status: 'idle',
      boundingBox: { top: 0, left: 0, width: 0, height: 0 },
    });
  }, [artifactCtx]);

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    toast.success('Copied to clipboard');
  };

  const handleDownload = () => {
    const blob = new Blob([message.content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maxxie-response-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Downloaded response');
  };

  // ── Thinking bubble ────────────────────────────────────────────────────
  if (agentType === 'thinking') {
    return (
      <div className="my-1">
        <ThinkingAccordion content={message.content} isLive />
      </div>
    );
  }

  if (agentType === 'retrieval') {
    return (
      <div className="my-1">
        <ThinkingAccordion content={message.content || 'Retrieving sources...'} isLive />
      </div>
    );
  }

  // ── Tool Call bubble ───────────────────────────────────────────────────
  if (agentType === 'tool_call') {
    return (
      <div className="my-1">
        <ToolCallBubble name={message._toolName || 'tool'} args={message._toolArgs} />
      </div>
    );
  }

  // ── Tool Result bubble ─────────────────────────────────────────────────
  if (agentType === 'tool_result') {
    return (
      <div className="my-1">
        <ToolResultBubble
          name={message._toolName || ''}
          onOpenSourcesArtifact={openSourcesArtifact}
          result={message.content}
          sources={message._sources}
        />
      </div>
    );
  }

  // ── Info bubble ────────────────────────────────────────────────────────
  if (agentType === 'info') {
    return <div className="my-1"><InfoBubble content={message.content} /></div>;
  }

  // ── User message ───────────────────────────────────────────────────────
  if (isUser) {
    const handleStartEdit = () => {
      setEditText(message.content);
      setIsEditing(true);
      // Auto-focus textarea after render
      setTimeout(() => editTextareaRef.current?.focus(), 50);
    };

    const handleCancelEdit = () => {
      setIsEditing(false);
      setEditText(message.content);
    };

    const handleSaveEdit = (shouldRegenerate: boolean) => {
      const trimmed = editText.trim();
      if (!trimmed) return;
      setIsEditing(false);
      if (trimmed !== message.content && onEditMessage) {
        onEditMessage(message, trimmed, shouldRegenerate);
      }
    };

    return (
      <div className="flex justify-end w-full">
        <div className="flex flex-col items-end gap-1 max-w-[75%]">

          {(message.file_urls?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-2 mb-1 justify-end">
              {message.file_urls!.map((url, i) => (
                <FilePreview key={i} url={url} />
              ))}
            </div>
          )}

          {/* Message Bubble / Edit Mode */}
          {isEditing ? (
            <div className="w-full min-w-[280px] flex flex-col gap-2">
              <textarea
                ref={editTextareaRef}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') handleCancelEdit();
                  if (e.key === 'Enter' && e.metaKey) handleSaveEdit(true);
                }}
                className="w-full rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-foreground leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                rows={Math.min(Math.max(editText.split('\n').length, 2), 10)}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  onClick={handleCancelEdit}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:bg-muted transition-all"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
                <button
                  onClick={() => handleSaveEdit(false)}
                  disabled={!editText.trim() || editText.trim() === message.content}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-muted hover:bg-muted/80 text-foreground transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save
                </button>
                <button
                  onClick={() => handleSaveEdit(true)}
                  disabled={!editText.trim()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  Save & Regenerate
                </button>
              </div>
            </div>
          ) : (
            <div className="relative bg-primary text-primary-foreground px-5 py-3 rounded-2xl shadow-sm">
              {/* Clipped Bottom Right */}
              <div className="absolute -bottom-1 right-0 w-4 h-4 bg-background rounded-tl-2xl" />
              <p className="relative z-10 text-sm leading-relaxed whitespace-pre-wrap">
                {message.content}
              </p>
            </div>
          )}

          {/* Actions (hidden during edit) */}
          {!isEditing && (
            <div className="flex items-center gap-1 pr-1">
              <button
                onClick={handleCopy}
                title="Copy"
                className="group p-1.5 rounded-lg hover:bg-muted transition-all"
              >
                <Copy className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
              </button>

              <button
                onClick={handleStartEdit}
                title="Edit"
                className="group p-1.5 rounded-lg hover:bg-muted transition-all"
              >
                <Pencil className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Assistant message ──────────────────────────────────────────────────
  return (
    <div className="flex flex-col items-start gap-1">
      {/* Avatar row */}
      <div className="flex items-center gap-1.5 mb-0.5 ml-0.5">
        <span className="text-[12px] font-medium text-muted-foreground">
          Maxxie{modelName ? ` · ${modelName}` : ''}
        </span>
        {message._cached && (
          <span className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
            cached
          </span>
        )}
        {message._isStreaming && (
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded bg-muted-foreground animate-pulse" />
          </span>
        )}
      </div>

      {/* Content */}
      <div className="max-w-[95%] px-0.5">
        {(message.file_urls?.length ?? 0) > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {message.file_urls!.map((url, i) => {
              const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(url) || url?.includes('image');
              if (isImage) {
                return <AssistantImage key={i} url={url} />;
              }
              return <FilePreview key={i} url={url} />;
            })}
          </div>
        )}

        {/* Parse content for thinking blocks, directory listings, etc */}
        {parseMessageContent(message.content).map((part, index) => {
          if (part.type === 'text' && part.content.trim()) {
            return <MarkdownContent key={index} content={part.content} />;
          } else if (part.type === 'thought') {
            return <ThinkingAccordion key={index} content={part.content} />;
          } else if (part.type === 'execution') {
            return (
              <Collapsible key={index}>
                <CollapsibleTrigger asChild>
                  <button className="flex items-center gap-2 py-2 px-3 rounded border border-border bg-muted/30 hover:bg-muted/50 transition-all w-full my-2">
                    <Terminal className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-xs font-medium text-muted-foreground">{part.title}</span>
                    <div className="flex-1" />
                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <pre className="p-3 rounded-lg bg-muted/30 text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-48 whitespace-pre-wrap border border-border">
                    {part.content}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            );
          } else if (part.type === 'directory') {
            return <DirectoryPreview key={index} path={part.title!} itemsStr={part.itemsStr!} />;
          } else if (part.type === 'tool_call') {
            return (
              <div key={index} className="my-1 w-full max-w-sm">
                <ToolCallBubble name={part.title || 'tool'} args={part.parsedJson ? part.parsedJson.arguments : undefined} />
              </div>
            );
          } else if (part.type === 'tool_result') {
            return (
              <div key={index} className="my-1 w-full max-w-sm">
                <ToolResultBubble name="Result" result={part.content} />
              </div>
            );
          }
          return null;
        })}

        {references.length > 0 && (
          <SourceCards onOpenArtifact={openSourcesArtifact} sources={references} />
        )}
      </div>

      {/* Action buttons */}
      {!message._isStreaming && (
        <div className="flex items-center gap-1 mt-2 rounded-xl bg-background/60 backdrop-blur px-2 py-1">
          {/* Copy */}
          <button
            onClick={handleCopy}
            title="Copy"
            className="group p-2 rounded-lg hover:bg-muted transition-all duration-200"
          >
            <Copy className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
          </button>

          {/* Regenerate */}
          {onRegenerate && (
            <button
              onClick={onRegenerate}
              title="Regenerate"
              className="group p-2 rounded-lg hover:bg-muted transition-all duration-200"
            >
              <RefreshCw className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:rotate-180 duration-500" />
            </button>
          )}

          {/* Read Aloud / Stop */}
          <button
            onClick={() => {
              if (isSpeaking) {
                speechSynthesis.cancel();
                setIsSpeaking(false);
              } else {
                const utterance = new SpeechSynthesisUtterance(message.content);
                utterance.lang = "en-US";
                utterance.onend = () => setIsSpeaking(false);
                utterance.onerror = () => setIsSpeaking(false);
                speechSynthesis.speak(utterance);
                setIsSpeaking(true);
              }
            }}
            title={isSpeaking ? "Stop reading" : "Read aloud"}
            className="group p-2 rounded-lg hover:bg-muted transition-all duration-200"
          >
            {isSpeaking ? (
              <VolumeX className="w-4 h-4 text-red-400 group-hover:text-red-500 animate-pulse" />
            ) : (
              <Volume2 className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
            )}
          </button>

          {/* Like */}
          <button
            title="Like"
            className="group p-2 rounded-lg hover:bg-muted transition-all duration-200"
          >
            <ThumbsUp className="w-4 h-4 text-muted-foreground group-hover:text-green-500" />
          </button>

          {/* Dislike */}
          <button
            title="Dislike"
            className="group p-2 rounded-lg hover:bg-muted transition-all duration-200"
          >
            <ThumbsDown className="w-4 h-4 text-muted-foreground group-hover:text-red-500" />
          </button>
        </div>
      )}
    </div>
  );
}
