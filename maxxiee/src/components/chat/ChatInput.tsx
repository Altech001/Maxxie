import { maxxieApi } from '@/api/maxxieAgent';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import { useFileScanner } from '@/hooks/useFileScanner';
import { ArrowUp, BrainCog, FileText, Paperclip, X, Zap, Square, type LucideIcon } from 'lucide-react';
import React, { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { toast } from "sonner";
import { useArtifact } from '@/hooks/use-artifact';



interface SpeedMode {
  id: string;
  label: string;
  desc: string;
  icon: LucideIcon;
}

const SPEED_MODES: SpeedMode[] = [
  { id: 'reasoning', label: 'Reasoning', desc: 'Takes a moment to respond', icon: BrainCog },
  { id: 'fast', label: 'Fast', desc: 'Answers right away', icon: Zap },
];

import { useModel } from '@/providers/ModelProvider';
import { useNavigate } from 'react-router-dom';
import { useLocalStorage } from "usehooks-ts";
import { SlashCommandMenu, slashCommands, type SlashCommand } from './slash-commands';
import { SuggestedActions } from './suggested-actions';

interface UploadedFile { name: string; url: string; }

interface ChatInputProps {
  onSend: (text: string, fileUrls: string[], speedMode: string) => void;
  isLoading: boolean;
  emptyState?: boolean;
  onStop?: () => void;
}

export default function ChatInput({ onSend, isLoading, emptyState, onStop }: ChatInputProps) {
  const { models, activeModelId, setActiveModelId } = useModel();
  const [text, setText] = useLocalStorage('chat-input-text', '');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [speedMode, setSpeedMode] = useState('fast');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState("");
  const [slashIndex, setSlashIndex] = useState(0);

  const currentMode = SPEED_MODES.find(m => m.id === speedMode)!;
  const { scanFiles, isScanning } = useFileScanner();

  let artifactCtx: ReturnType<typeof useArtifact> | null = null;
  try { artifactCtx = useArtifact(); } catch { /* Ignore if no provider */ }

  // Stable autofocus: runs once on mount, no external deps
  useEffect(() => {
    // RAF ensures the DOM is painted and the element is ready to receive focus
    const raf = requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | React.ClipboardEvent) => {
    let selectedFiles: File[] = [];

    if ('target' in e && 'files' in e.target && e.target.files) {
      selectedFiles = Array.from(e.target.files);
    } else if ('clipboardData' in e) {
      const items = e.clipboardData?.items;
      if (items) {
        selectedFiles = Array.from(items)
          .filter(item => item.type.startsWith('image/'))
          .map(item => item.getAsFile())
          .filter((file): file is File => file !== null);
      }
    }

    if (!selectedFiles.length) return;

    // Scan and validate files first
    const validFiles = await scanFiles(selectedFiles);
    if (!validFiles.length) {
      if ('target' in e && 'value' in e.target) e.target.value = '';
      return;
    }

    setUploading(true);
    const uploaded: UploadedFile[] = [];
    try {
      for (const file of validFiles) {
        const { url } = await maxxieApi.uploadFile(file);
        uploaded.push({ name: file.name || 'Uploaded File', url });
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Failed to upload one or more files');
    } finally {
      setFiles(prev => [...prev, ...uploaded]);
      setUploading(false);
      if ('target' in e && 'value' in e.target) e.target.value = '';
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const hasImages = Array.from(items).some(item => item.type.startsWith('image/'));
    if (hasImages) {
      e.preventDefault();
      await handleFileChange(e);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSend = () => {
    if ((!text.trim() && files.length === 0) || isLoading) return;
    onSend(text.trim(), files.map(f => f.url), speedMode);
    setText('');
    setFiles([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashOpen) {
      const filtered = slashCommands.filter(cmd => cmd.name.startsWith(slashQuery.toLowerCase()));
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex(prev => Math.max(0, prev - 1));
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex(prev => Math.min(filtered.length - 1, prev + 1));
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[slashIndex]) {
          handleSlashSelect(filtered[slashIndex]);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashOpen(false);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleSlashSelect = (cmd: SlashCommand) => {
    setSlashOpen(false);
    setText("");
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    switch (cmd.action) {
      case "new":
        navigate("/");
        break;
      case "clear":
        toast.info("Clear chat not implemented yet.");
        break;
      case "rename":
        toast("Rename is available from the sidebar chat menu.");
        break;
      case "model": {
        const modelBtn = document.querySelector<HTMLButtonElement>("[data-testid='model-selector']");
        modelBtn?.click();
        break;
      }
      case "theme":
        document.documentElement.classList.toggle('dark');
        break;
      case "delete":
        toast.info("Delete chat not implemented yet.");
        break;
      case "purge":
        toast.info("Purge chats not implemented yet.");
        break;
      default:
        break;
    }
  };

  const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'auto';
    const newHeight = Math.min(e.target.scrollHeight, 160);
    e.target.style.height = `${newHeight}px`;
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-2 transition-all duration-500">
      {/* Suggested Actions */}
      {emptyState && (
        <div className="mb-6 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
          <SuggestedActions onSend={onSend} />
        </div>
      )}

      <div className="relative group">
        {/* Multi-layered Glow effect */}
        <div className="absolute -inset-1 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent rounded-[22px] blur-xl opacity-0 group-focus-within:opacity-100 transition-opacity duration-1000"></div>

        <div className="relative border border-border/60 hover:border-primary/30 backdrop-blur-xl rounded-[20px] bg-card/60 transition-[border-color,box-shadow,background-color] duration-300 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10 outline-none">

          {/* File Previews */}
          {files.length > 0 && (
            <div className="px-4 pt-3 flex flex-wrap gap-2.5 border-b border-border/20 pb-3 bg-muted/10 rounded-t-[20px]">
              {files.map((file, i) => {
                const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(file.name) || file.url.includes('image');
                const isPdf = /\.(pdf)$/i.test(file.name) || file.url.includes('pdf');

                const handleFileClick = () => {
                  if (isPdf && artifactCtx) {
                    artifactCtx.setArtifact({
                      documentId: `pdf-${Date.now()}`,
                      title: file.name,
                      kind: "pdf" as any,
                      content: file.url,
                      isVisible: true,
                      status: "idle",
                      boundingBox: { top: 0, left: 0, width: 0, height: 0 },
                    });
                  } else if (isImage || isPdf) {
                    window.open(file.url, '_blank');
                  } else {
                    const a = document.createElement('a');
                    a.href = file.url;
                    a.download = file.name;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                  }
                };

                if (isImage) {
                  return (
                    <div key={i} className="group relative inline-block">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div onClick={handleFileClick} className="bg-background p-1 rounded-lg shadow-sm border border-border/40 hover:border-primary/30 transition-all hover:scale-[1.02] cursor-pointer overflow-hidden">
                              <img src={file.url} alt={file.name} className="h-14 w-auto max-w-[120px] object-cover rounded-md" />
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="z-[100]">Click to view</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <button
                        onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                        className="absolute -top-1.5 -right-1.5 p-1 bg-foreground text-background rounded-full shadow-lg hover:scale-110 transition-transform opacity-0 group-hover:opacity-100 z-10"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div key={i} className="flex items-center gap-2 bg-background/50 rounded-lg pl-2 pr-2.5 py-1.5 text-[11px] relative group overflow-hidden border border-border/40 h-[44px] hover:border-primary/20 transition-all">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div onClick={handleFileClick} className="flex items-center gap-2 cursor-pointer transition-opacity">
                            <div className="w-7 h-7 rounded-md bg-muted/50 flex items-center justify-center shadow-sm relative shrink-0">
                              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
                              {isPdf && <span className="absolute -bottom-1 -right-1 bg-red-500 text-white text-[6px] font-bold px-1 py-0.5 rounded-sm leading-none">PDF</span>}
                            </div>
                            <span className="truncate max-w-[80px] font-medium text-foreground/80">{file.name}</span>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="z-[100]">Click to view or download</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                    <button onClick={(e) => { e.stopPropagation(); removeFile(i); }} className="text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 rounded-md p-1 transition-colors ml-0.5">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="relative">
            {slashOpen && (
              <SlashCommandMenu
                onClose={() => setSlashOpen(false)}
                onSelect={handleSlashSelect}
                query={slashQuery}
                selectedIndex={slashIndex}
              />
            )}
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => {
              const val = e.target.value;
              setText(val);

              // Slash command detection
              const cursor = e.target.selectionStart;
              const lastSlash = val.lastIndexOf('/', cursor - 1);
              if (lastSlash >= 0 && !val.substring(lastSlash, cursor).includes(' ') && !val.substring(lastSlash, cursor).includes('\n')) {
                setSlashOpen(true);
                setSlashQuery(val.substring(lastSlash + 1, cursor));
                setSlashIndex(0);
              } else {
                setSlashOpen(false);
              }

              autoResize(e);
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={emptyState ? 'Ask Maxxie anything...' : 'Reply Maxxie...'}
            rows={1}
            autoFocus
            className={`w-full resize-none bg-transparent px-4 ${files.length > 0 ? 'pt-3' : 'pt-[18px]'} pb-14 text-[12px] font-medium text-foreground placeholder:text-muted-foreground/40 focus:outline-none leading-[1.6] scrollbar-none overflow-hidden`}
            style={{ minHeight: '60px', maxHeight: '180px' }}
          />

          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }}
                      disabled={uploading || isScanning}
                      className={`p-2 rounded-xl border border-border/30 bg-background/50 hover:bg-muted hover:border-primary/20 transition-all text-muted-foreground hover:text-foreground active:scale-95 ${isScanning ? 'animate-pulse' : ''}`}
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="z-[100]">{isScanning ? "Scanning..." : "Attach file"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.gif,.webp,.json,.js,.ts,.py,.html,.css,.md"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
              <DropdownMenu modal={false}>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className="flex items-center gap-1.5 text-[11px] font-bold text-foreground/60 hover:text-primary transition-all px-2.5 py-2 rounded-xl hover:bg-muted/50 border border-transparent hover:border-border/30 active:scale-95 focus:outline-none">
                          <currentMode.icon className="w-3.5 h-3.5 text-primary/80" />
                          <span className="">{currentMode.label}</span>
                        </button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="z-[100]">Switch speed mode</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <DropdownMenuContent align="end" className="w-56 rounded-2xl shadow-2xl p-1.5 border-border/40 backdrop-blur-2xl bg-background/95 z-[100]" sideOffset={8}>
                  {SPEED_MODES.map((mode) => (
                    <DropdownMenuItem
                      key={mode.id}
                      onClick={() => setSpeedMode(mode.id)}
                      className={`rounded-xl px-3 py-2.5 cursor-pointer flex items-start gap-3 transition-colors ${speedMode === mode.id ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60'}`}
                    >
                      <mode.icon className={`w-4 h-4 mt-0.5 shrink-0 ${speedMode === mode.id ? 'text-primary' : 'text-muted-foreground'}`} />
                      <div>
                        <p className="text-[13px] font-bold leading-tight">{mode.label}</p>
                        <p className="text-[11px] opacity-60 mt-0.5 leading-tight">{mode.desc}</p>
                      </div>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    {isLoading ? (
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          onStop?.();
                        }}
                        className="p-2 rounded-xl transition-all duration-300 bg-destructive/90 text-destructive-foreground hover:bg-destructive hover:scale-105 active:scale-95 shadow-lg shadow-destructive/20"
                      >
                        <Square className="w-4 h-4 fill-current" />
                      </button>
                    ) : (
                      <button
                        onClick={handleSend}
                        disabled={!text.trim() && files.length === 0}
                        className={`p-2 rounded-xl transition-all duration-300 ${text.trim() || files.length > 0
                          ? 'bg-primary text-primary-foreground hover:scale-105 active:scale-95'
                          : 'bg-muted/50 text-muted-foreground/20 cursor-not-allowed'
                          }`}
                      >
                        <ArrowUp className="w-4 h-4 stroke-[3]" />
                      </button>
                    )}
                  </TooltipTrigger>
                  <TooltipContent side="top" className="z-[100]">{isLoading ? "Stop generating" : "Send message"}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-[10px] text-muted-foreground/40 mt-4">
        Maxxie AI can make <span className="text-destructive/60 cursor-pointer hover:text-destructive transition-colors underline decoration-dotted underline-offset-2">Mistakes</span>
      </p>
    </div>
  );
}
