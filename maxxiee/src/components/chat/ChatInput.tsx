import React, { useState, useRef, type ChangeEvent } from 'react';
import { ArrowUp, Paperclip, Zap, X, FileText, BrainCog, type LucideIcon, Sparkles } from 'lucide-react';
import { maxxieApi } from '@/api/maxxieAgent';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { useFileScanner } from '@/hooks/useFileScanner';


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

function ModelIcon({ name }: { name: string }) {
  if (name?.toLowerCase().includes('llama')) return <span className="text-[10px] font-bold text-purple-500">🦙</span>;
  if (name?.toLowerCase().includes('mistral')) return <span className="text-[10px] font-bold text-blue-500">M</span>;
  if (name?.toLowerCase().includes('deepseek')) return <span className="text-[10px] font-bold text-emerald-500">DS</span>;
  if (name?.toLowerCase().includes('gemma')) return <span className="text-[10px] font-bold text-blue-400">G</span>;
  if (name?.toLowerCase().includes('qwen')) return <span className="text-[10px] font-bold text-violet-500">Q</span>;
  return <span className="text-[10px] font-bold text-muted-foreground">AI</span>;
}

import { type AgentModel } from '@/api/maxxieAgent';

interface UploadedFile { name: string; url: string; }

interface ChatInputProps {
  onSend: (text: string, fileUrls: string[], speedMode: string) => void;
  isLoading: boolean;
  emptyState?: boolean;
  models?: AgentModel[];
  activeModel?: string;
  onModelSelect?: (modelId: string) => void;
}

export default function ChatInput({ onSend, isLoading, emptyState, models = [], activeModel, onModelSelect }: ChatInputProps) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [speedMode, setSpeedMode] = useState('fast');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentMode = SPEED_MODES.find(m => m.id === speedMode)!;

  const { scanFiles, isScanning } = useFileScanner();

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;

    // Scan and validate files first
    const validFiles = await scanFiles(selectedFiles);
    if (!validFiles.length) {
      e.target.value = '';
      return;
    }

    setUploading(true);
    const uploaded: UploadedFile[] = [];
    try {
      for (const file of validFiles) {
        const { url } = await maxxieApi.uploadFile(file);
        uploaded.push({ name: file.name, url });
      }
    } catch (error) {
      console.error('Upload error:', error);
      toast.error('Failed to upload one or more files');
    } finally {
      setFiles(prev => [...prev, ...uploaded]);
      setUploading(false);
      e.target.value = '';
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
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
  };

  return (
    <div className={`w-full ${emptyState ? 'max-w-5xl' : 'max-w-5xl'} mx-auto px-4 pb-4`}>
      <div className="relative border border-border hover:border-primary/20 rounded-2xl bg-card shadow-sm transition-all duration-200 focus-within:border-primary/30">
        {files.length > 0 && (
          <div className="px-4 pt-3 flex flex-wrap gap-3">
            {files.map((file, i) => {
              const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(file.name) || file.url.includes('image');
              const isPdf = /\.(pdf)$/i.test(file.name) || file.url.includes('pdf');

              const handleFileClick = () => {
                if (isImage || isPdf) {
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
                    <div onClick={handleFileClick} className="bg-white p-1 rounded-lg shadow-sm border border-border/50 transition-all group-hover:scale-105 cursor-pointer" title="Click to view">
                      <img src={file.url} alt={file.name} className="h-12 w-auto max-w-[120px] object-contain rounded-md" />
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); removeFile(i); }}
                      className="absolute -top-1.5 -right-1.5 p-0.5 bg-foreground text-background rounded-full shadow-sm hover:opacity-80"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              }

              return (
                <div key={i} className="flex items-center gap-2 bg-muted rounded pl-2 pr-3 py-1.5 text-xs relative group overflow-hidden border border-border h-[56px]">
                  <div onClick={handleFileClick} className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity" title="Click to view or download">
                    <div className="w-8 h-8 rounded bg-background flex items-center justify-center shadow-sm relative">
                      <FileText className="w-4 h-4 text-muted-foreground" />
                      {isPdf && <span className="absolute -bottom-1 -right-1 bg-red-500 text-white text-[8px] font-bold px-1 py-0.5 rounded">PDF</span>}
                    </div>
                    <span className="truncate max-w-[120px] font-medium hover:underline">{file.name}</span>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); removeFile(i); }} className="text-muted-foreground hover:text-foreground hover:bg-background rounded-md p-1 transition-colors ml-1">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => { setText(e.target.value); autoResize(e); }}
          onKeyDown={handleKeyDown}
          placeholder={emptyState ? 'Ask anything privately' : 'Reply...'}
          rows={1}
          className={`w-full resize-none bg-transparent px-4 ${files.length > 0 ? 'pt-2' : 'pt-3'} pb-11 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none`}
          style={{ minHeight: files.length > 0 ? '54px' : '44px', maxHeight: '160px' }}
        />

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                fileInputRef.current?.click();
              }}
              disabled={uploading || isScanning}
              className={`p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground ${isScanning ? 'animate-pulse' : ''}`}
              title={isScanning ? "Scanning..." : "Attach file"}
            >
              <Paperclip className="w-4 h-4" />
            </button>
            {/* Accept all files except executables */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.gif,.webp,.json,.js,.ts,.py,.html,.css,.md"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button type="button" className="flex items-center gap-1 text-xs font-medium text-primary hover:opacity-80 transition-opacity px-1 py-1 rounded">
                  <currentMode.icon className="w-3.5 h-3.5" />
                  <span>{currentMode.label}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-md shadow-lg p-1.5" sideOffset={8}>
                {SPEED_MODES.map((mode) => (
                  <DropdownMenuItem
                    key={mode.id}
                    onClick={() => setSpeedMode(mode.id)}
                    className={`rounded-lg px-3 py-2.5 cursor-pointer flex items-start gap-3 ${speedMode === mode.id ? 'bg-muted' : ''}`}
                  >
                    <mode.icon className={`w-4 h-4 mt-0.5 shrink-0 ${speedMode === mode.id ? 'text-primary' : 'text-muted-foreground'}`} />
                    <div>
                      <p className="text-[13px] font-medium leading-tight">{mode.label}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{mode.desc}</p>
                    </div>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {models.length > 0 && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button type="button" title="Change model" className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                    {models.find(m => m.id === activeModel)?.name}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-52 rounded-xl shadow-lg p-1.5" sideOffset={8}>
                  <DropdownMenuLabel className="text-[11px] text-muted-foreground font-normal px-3 py-1.5">
                    Change model
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {models.slice(0, 8).map((m) => (
                    <DropdownMenuItem key={m.id} onClick={() => onModelSelect?.(m.id)} className="rounded-lg gap-3 py-2 text-[13px] cursor-pointer">
                      <span className="w-4 h-4 flex items-center justify-center shrink-0">
                        <ModelIcon name={m.name} />
                      </span>
                      {m.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <button
              onClick={handleSend}
              disabled={(!text.trim() && files.length === 0) || isLoading}
              className="p-1.5 rounded-lg bg-muted hover:bg-border transition-colors text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-muted-foreground mt-2">
        Maxxie AI can make{' '}<span className="underline font-medium cursor-pointer text-destructive">Mistakes{' '}</span>{' '}Review and check before using.
      </p>
    </div>
  );
}
