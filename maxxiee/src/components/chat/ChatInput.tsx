import React, { useState, useRef, type ChangeEvent } from 'react';
import { ArrowUp, Paperclip, Zap, X, FileText, BrainCog, type LucideIcon } from 'lucide-react';
import { maxxieApi } from '@/api/maxxieAgent';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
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
    <div className={`w-full ${emptyState ? 'max-w-4xl' : 'max-w-4xl'} mx-auto px-4 pb-4`}>
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2 px-1">
          {files.map((file, i) => {
            const isImage = /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(file.name) || file.url.includes('image');
            return (
              <div key={i} className="flex items-center gap-2 bg-muted rounded pl-2 pr-3 py-1.5 text-xs relative group overflow-hidden">
                {isImage ? (
                  <img src={file.url} alt={file.name} className="w-8 h-8 rounded object-cover shadow-sm bg-background" />
                ) : (
                  <div className="w-8 h-8 rounded bg-background flex items-center justify-center shadow-sm">
                    <FileText className="w-4 h-4 text-muted-foreground" />
                  </div>
                )}
                <span className="truncate max-w-[120px] font-medium">{file.name}</span>
                <button onClick={() => removeFile(i)} className="text-muted-foreground hover:text-foreground hover:bg-background rounded-md p-1 transition-colors">
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="relative border border-border hover:border-primary/20 rounded-2xl bg-card shadow-sm">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => { setText(e.target.value); autoResize(e); }}
          onKeyDown={handleKeyDown}
          placeholder={emptyState ? 'Ask anything privately' : 'Reply...'}
          rows={1}
          className="w-full resize-none bg-transparent px-4 pt-3 pb-11 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          style={{ minHeight: '44px', maxHeight: '160px' }}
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-1 text-xs font-medium text-primary hover:opacity-80 transition-opacity px-1 py-1 rounded">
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

            {models && models.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-1 text-xs font-medium text-foreground border border-border rounded px-2.5 py-1.5 hover:bg-muted transition-colors">
                    <span className="truncate max-w-[120px]">{models.find(m => m.id === activeModel)?.name || 'Select Model'}</span>
                    <svg className="w-3 h-3 ml-0.5 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 max-h-64 overflow-y-auto rounded shadow-lg p-1.5" sideOffset={8}>
                  {models.map((m) => (
                    <DropdownMenuItem
                      key={m.id}
                      onClick={() => onModelSelect?.(m.id)}
                      className={`rounded-lg px-3 py-2 text-[13px] cursor-pointer flex flex-col items-start gap-0.5 ${activeModel === m.id ? 'bg-muted font-medium' : ''}`}
                    >
                      <span>{m.name}</span>
                      <span className="text-[10px] text-muted-foreground">{m.provider} · {m.category}</span>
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
        AI can make{' '}<span className="underline font-medium cursor-pointer text-destructive">mistakes</span>.
      </p>
    </div>
  );
}
