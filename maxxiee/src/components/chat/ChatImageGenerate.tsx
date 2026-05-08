import React, { useState, useRef, useEffect, type ChangeEvent } from 'react';
import {
    Image as ImageIcon, ArrowUp, X, Menu, Images,
    Download, Trash2, RefreshCw, Sparkles, Loader2, Check,
    Bot,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { maxxieApi } from '@/api/maxxieAgent';
import Sidebar, { type Conversation } from './Sidebar';
import { toast } from 'sonner';
import { useListImages } from '@/hooks/listimages';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface GeneratedImage {
    id: string;
    url: string;
    prompt: string;
    originalPrompt: string;
    status: 'generating' | 'done' | 'error';
    progress: number;
    stage?: string;
    error?: string;
}

function ImageWithSkeleton({ src, alt }: { src: string; alt: string }) {
    const [loaded, setLoaded] = useState(false);
    return (
        <div className="relative w-full h-full min-h-[inherit]">
            {!loaded && (
                <div className="absolute inset-0 z-10">
                    <Skeleton className="w-full h-full" />
                </div>
            )}
            <img
                src={src}
                alt={alt}
                onLoad={() => setLoaded(true)}
                className={cn(
                    "w-full h-auto transition-all duration-700",
                    loaded ? "opacity-100 blur-0 scale-100" : "opacity-0 blur-xl scale-105"
                )}
            />
        </div>
    );
}

function generateId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

export default function ChatImageGenerate() {
    const [text, setText] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [images, setImages] = useState<GeneratedImage[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const canvasRef = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const queryClient = useQueryClient();

    const currentSessionId = searchParams.get('session');

    // Fetch inspiring images for the empty state gallery
    const { data: pexelsData, isLoading: pexelsLoading } = useListImages('creative digital art', 20);

    const isGenerating = images.some(img => img.status === 'generating');

    // Fetch sessions for sidebar
    const { data: agentSessions = [] } = useQuery({
        queryKey: ['agent-sessions'],
        queryFn: () => maxxieApi.listSessions(),
        refetchInterval: 60_000,
    });

    const agentConversations: Conversation[] = agentSessions.map(s => ({
        id: s.session_id,
        title: s.title || `Chat (${s.model.split('/').pop()})`,
    }));

    const handleDelete = async (idOrIds: string | string[]) => {
        try {
            const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
            await Promise.all(ids.map(id => maxxieApi.deleteSession(id)));
            queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
        } catch (e) { console.error(e); }
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageFile(file);
            setImagePreviewUrl(URL.createObjectURL(file));
        }
        e.target.value = '';
    };

    const removeImage = () => {
        setImageFile(null);
        if (imagePreviewUrl) {
            URL.revokeObjectURL(imagePreviewUrl);
            setImagePreviewUrl(null);
        }
    };

    // Scroll to bottom when new image is added
    useEffect(() => {
        if (canvasRef.current) {
            canvasRef.current.scrollTop = canvasRef.current.scrollHeight;
        }
    }, [images]);

    // Fetch history with React Query for better caching
    const { data: historyData, isLoading: historyLoading } = useQuery({
        queryKey: ['chat-history', currentSessionId],
        queryFn: () => maxxieApi.getHistory(currentSessionId!),
        enabled: !!currentSessionId,
        staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    });

    // Sync history to local images state
    useEffect(() => {
        if (historyData?.history) {
            const historyImages: GeneratedImage[] = [];
            for (let i = 0; i < historyData.history.length; i++) {
                const msg = historyData.history[i];
                const next = historyData.history[i + 1];
                if (msg.role === 'user' && next?.role === 'assistant') {
                    let nextContent = '';
                    if (typeof next.content === 'string') {
                        nextContent = next.content;
                    } else if (Array.isArray(next.content)) {
                        nextContent = next.content.filter((item: any) => item.type === 'text' && item.text).map((item: any) => item.text).join('\n');
                    } else {
                        nextContent = JSON.stringify(next.content);
                    }

                    let msgContent = '';
                    if (typeof msg.content === 'string') {
                        msgContent = msg.content;
                    } else if (Array.isArray(msg.content)) {
                        msgContent = msg.content.filter((item: any) => item.type === 'text' && item.text).map((item: any) => item.text).join('\n');
                    } else {
                        msgContent = JSON.stringify(msg.content);
                    }

                    historyImages.push({
                        id: `hist-${i}`,
                        url: next.file_urls?.[0] || '',
                        prompt: nextContent.replace('Generated image for: ', ''),
                        originalPrompt: msgContent,
                        status: 'done',
                        progress: 100,
                        stage: msg.file_urls?.[0] ? 'Referenced Image' : undefined
                    });
                    i++;
                }
            }
            setImages(historyImages);
        } else if (!currentSessionId) {
            setImages([]);
        }
    }, [historyData, currentSessionId]);

    const generateImage = async (prompt: string) => {
        const id = generateId();
        const newImg: GeneratedImage = {
            id,
            url: '',
            prompt: '',
            originalPrompt: prompt,
            status: 'generating',
            progress: 0,
            stage: 'Initiating...'
        };

        setImages(prev => [...prev, newImg]);
        setText('');

        // Store image file reference to clear it later
        const refFile = imageFile;
        removeImage();

        try {
            let referenceImageUrl = '';

            // Step 0: Upload reference image if exists
            if (refFile) {
                const formData = new FormData();
                formData.append('file', refFile);
                const uploadResp = await fetch('/api/v1/files/upload', {
                    method: 'POST',
                    body: formData,
                });
                if (uploadResp.ok) {
                    const uploadData = await uploadResp.json();
                    referenceImageUrl = uploadData.url;
                }
            }

            const response = await fetch('/api/v1/generate/image', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt,
                    session_id: currentSessionId,
                    image_url: referenceImageUrl
                }),
            });

            if (!response.ok) throw new Error('Failed to start generation');

            const reader = response.body?.getReader();
            if (!reader) throw new Error('No readable stream');

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (!line.trim()) continue;

                    try {
                        const { event, data } = JSON.parse(line);

                        if (event === 'stage') {
                            setImages(prev => prev.map(img =>
                                img.id === id ? {
                                    ...img,
                                    stage: data.stage,
                                    progress: data.progress,
                                    prompt: data.enhanced || img.prompt
                                } : img
                            ));
                        } else if (event === 'done') {
                            setImages(prev => prev.map(img =>
                                img.id === id ? {
                                    ...img,
                                    url: data.image_url,
                                    prompt: data.enhanced_prompt,
                                    status: 'done',
                                    progress: 100
                                } : img
                            ));
                            queryClient.invalidateQueries({ queryKey: ['agent-sessions'] });
                            queryClient.invalidateQueries({ queryKey: ['chat-history', currentSessionId] });
                            toast.success('Image generated successfully');
                        } else if (event === 'error') {
                            throw new Error(data.error);
                        }
                    } catch (e) {
                        console.error('Error parsing stream line:', e, line);
                    }
                }
            }
        } catch (error: any) {
            setImages(prev => prev.map(img =>
                img.id === id
                    ? { ...img, status: 'error', error: error?.message || 'Generation failed', progress: 0 }
                    : img
            ));
            toast.error('Image generation failed');
        }
    };

    const handleSend = () => {
        if (!text.trim() || isGenerating) return;
        generateImage(text.trim());
    };

    const handleRegenerate = (img: GeneratedImage) => {
        // Remove the old one and regenerate
        setImages(prev => prev.filter(i => i.id !== img.id));
        generateImage(img.originalPrompt);
    };

    const handleDeleteImage = (id: string) => {
        setImages(prev => prev.filter(i => i.id !== id));
        toast.success('Image removed');
    };

    const handleDownload = async (img: GeneratedImage) => {
        try {
            const response = await fetch(img.url);
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `maxxie-image-${Date.now()}.jpg`;
            a.click();
            URL.revokeObjectURL(url);
            toast.success('Image downloaded');
        } catch {
            // Fallback: open in new tab
            window.open(img.url, '_blank');
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        e.target.style.height = 'auto';
        e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
    };

    return (
        <div className="flex h-screen bg-background overflow-hidden custom-scrollbar ">
            <Sidebar
                conversations={agentConversations}
                activeId={null}
                onSelect={(id) => navigate(`/?session=${id}`)}
                onNewChat={() => navigate('/')}
                onDelete={handleDelete}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />
            <div className="flex-1 flex flex-col min-w-0">
                {/* Mobile header */}
                <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-border">
                    <button
                        onClick={() => setSidebarOpen(true)}
                        className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                    >
                        <Menu className="w-5 h-5" />
                    </button>
                    <span className="text-sm font-semibold">Maxxie.ai</span>
                </div>

                {/* Canvas area */}
                <div className="flex-1 flex flex-col overflow-hidden">
                    <div ref={canvasRef} className="flex-1 overflow-y-auto">
                        {images.length === 0 ? (
                            <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden">
                                {/* Foreground Text (Centered over everything) */}
                                <div className="relative z-20 text-center px-4 pointer-events-none pb-12">
                                    <h1 className="text-4xl sm:text-5xl font-bold text-foreground tracking-tight mb-4 drop-shadow-xl shadow-black/50">
                                        Maxxie Studio
                                    </h1>
                                    <p className="text-sm sm:text-base text-foreground/80 max-w-lg mx-auto drop-shadow-md shadow-black font-medium">
                                        Describe the image you want and Maxxie will generate it using AI. Let your creativity flow!
                                    </p>
                                </div>

                                {/* Background Masonry layer */}
                                <div className="absolute inset-0 z-0 overflow-hidden px-4 sm:px-6 pt-4 pb-20 pointer-events-none">
                                    <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent z-30 pointer-events-none" />
                                    {pexelsLoading ? (
                                        <div className="flex items-center justify-center h-full">
                                            <Loader2 className="w-8 h-8 animate-spin text-primary" />
                                        </div>
                                    ) : (
                                        <div className="columns-2 md:columns-3 lg:columns-4 xl:columns-5 gap-4 space-y-4">
                                            {pexelsData?.photos.map((photo) => (
                                                <div
                                                    key={photo.id}
                                                    className="break-inside-avoid relative rounded-2xl overflow-hidden bg-background pointer-events-none"
                                                >
                                                    {/* Overlay to push it behind a bit */}
                                                    <div className="absolute inset-0 bg-background/40 z-10 pointer-events-none" />

                                                    <img
                                                        src={photo.src.large}
                                                        alt={photo.alt}
                                                        className="w-full h-auto object-cover opacity-30 blur-md pointer-events-none"
                                                        loading="lazy"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
                                {images.map(img => (
                                    <div key={img.id} className="flex flex-col gap-3">
                                        {/* User prompt bubble */}
                                        <div className="flex justify-end">
                                            <div className="bg-muted/50 rounded-xl rounded-br-none px-4 py-2.5 max-w-[80%] relative">
                                                <div className="absolute bottom-0 right-0 w-2 h-2 rounded-full  ml-2"></div>
                                                {/* Reference Image in history */}
                                                {img.originalPrompt === text && imagePreviewUrl && (
                                                    <div className="mb-2 rounded-lg overflow-hidden border border-border/20">
                                                        <img src={imagePreviewUrl} alt="Reference" className="max-w-full h-auto max-h-40 object-cover" />
                                                    </div>
                                                )}
                                                <p className="text-sm font-medium text-foreground">{img.originalPrompt}</p>
                                            </div>
                                        </div>

                                        {/* Image result */}
                                        <div className="flex items-start gap-2">
                                            <div className="flex-1 min-w-0">
                                                {img.status === 'generating' && (
                                                    <div className="rounded-xl max-w-[400px] border border-border/20 overflow-hidden bg-muted/20 relative">
                                                        <Skeleton className="aspect-square w-full h-full absolute inset-0 opacity-50" />
                                                        <div className="aspect-square flex flex-col items-center justify-center gap-4 relative z-10">
                                                            <div className="text-center space-y-3 px-6">
                                                                <div className="flex justify-center">
                                                                    <Sparkles className="w-6 h-6 text-primary animate-pulse" />
                                                                </div>
                                                                <p className="text-sm font-medium text-foreground/80">{img.stage || 'Preparing your creation...'}</p>
                                                                <div className="w-48 h-1.5 bg-muted rounded-full overflow-hidden mx-auto shadow-inner">
                                                                    <div
                                                                        className="h-full bg-primary rounded-full transition-all duration-700 ease-out shadow-[0_0_8px_rgba(var(--primary),0.5)]"
                                                                        style={{ width: `${img.progress}%` }}
                                                                    />
                                                                </div>
                                                                <div className="flex items-center justify-center gap-2">
                                                                    <span className="text-[11px] text-muted-foreground font-mono">{Math.round(img.progress)}%</span>
                                                                    <span className="text-[10px] text-muted-foreground/40">•</span>
                                                                    <span className="text-[11px] text-muted-foreground italic">Maxxie Studio</span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {img.status === 'error' && (
                                                    <div className="border border-destructive/30 bg-destructive/5 p-6 flex flex-col items-center gap-3 max-w-md rounded-xl">
                                                        <img src="/error.png" alt="error" className="w-10 h-10 dark:invert" />
                                                        <p className="text-sm text-destructive font-medium">Generation Failed</p>
                                                        <p className="text-xs text-muted-foreground text-center">{img.error}</p>
                                                        <button
                                                            onClick={() => handleRegenerate(img)}
                                                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-foreground text-background text-xs font-medium hover:opacity-90 transition-opacity"
                                                        >
                                                            <RefreshCw className="w-3.5 h-3.5" /> Retry
                                                        </button>
                                                    </div>
                                                )}

                                                {img.status === 'done' && (
                                                    <div className="space-y-2">
                                                        <div className="relative group rounded-xl overflow-hidden border border-border shadow-sm max-w-md bg-muted/20 min-h-[300px]">
                                                            <ImageWithSkeleton src={img.url} alt="Generated" />
                                                            {/* Overlay actions */}
                                                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-300 flex items-end justify-center pb-4 opacity-0 group-hover:opacity-100 z-20">
                                                                <div className="flex gap-2 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300">
                                                                    <button
                                                                        onClick={() => handleDownload(img)}
                                                                        className="p-2.5 rounded-full bg-white/90 text-foreground hover:bg-white shadow-lg transition-all hover:scale-110"
                                                                        title="Download"
                                                                    >
                                                                        <Download className="w-4 h-4" />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleRegenerate(img)}
                                                                        className="p-2.5 rounded-full bg-white/90 text-foreground hover:bg-white shadow-lg transition-all hover:scale-110"
                                                                        title="Regenerate"
                                                                    >
                                                                        <RefreshCw className="w-4 h-4" />
                                                                    </button>
                                                                    <button
                                                                        onClick={() => handleDeleteImage(img.id)}
                                                                        className="p-2.5 rounded-full bg-white/90 text-destructive hover:bg-white shadow-lg transition-all hover:scale-110"
                                                                        title="Delete"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                            {/* Done badge */}
                                                            <div className="absolute bottom-3 right-3 bg-black/20 backdrop-blur-md rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow-sm border border-white/10 z-20">
                                                                <img src="/logo.png" className="h-4 w-4" />
                                                                <span className="text-[10px] font-medium text-white">MaxxieAI</span>
                                                            </div>
                                                        </div>
                                                        {/* Action buttons below image */}
                                                        <div className="flex items-center gap-1 max-w-md">
                                                            <button onClick={() => handleDownload(img)} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground" title="Download">
                                                                <Download className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button onClick={() => handleRegenerate(img)} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground" title="Regenerate">
                                                                <RefreshCw className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button onClick={() => handleDeleteImage(img.id)} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-destructive" title="Delete">
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Input area — always at bottom */}
                    <div className="bg-background">
                        <div className="max-w-3xl mx-auto">
                            <div className="relative border border-border hover:border-primary/20 bg-card rounded-2xl transition-all duration-200 focus-within:border-primary/30">
                                {imagePreviewUrl && (
                                    <div className="px-4 pt-3">
                                        <div className="group relative inline-block">
                                            <div className="bg-white p-1 rounded-lg shadow-sm border border-border/50 transition-all group-hover:scale-105">
                                                <img src={imagePreviewUrl} alt="Preview" className="h-12 w-auto max-w-[120px] object-contain rounded-md" />
                                            </div>
                                            <button
                                                onClick={removeImage}
                                                className="absolute -top-1.5 -right-1.5 p-0.5 bg-foreground text-background rounded-full shadow-sm hover:opacity-80"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </div>
                                    </div>
                                )}

                                <textarea
                                    ref={textareaRef}
                                    value={text}
                                    onChange={(e) => { setText(e.target.value); autoResize(e); }}
                                    onKeyDown={handleKeyDown}
                                    placeholder={imageFile ? 'Describe changes based on the image' : 'Describe the image you want to create...'}
                                    rows={1}
                                    className={`w-full resize-none bg-transparent px-4 ${imageFile ? 'pt-2' : 'pt-4'} pb-12 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none`}
                                    style={{ minHeight: imageFile ? '64px' : '80px', maxHeight: '160px' }}
                                />

                                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
                                    <div>
                                        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                                        {!imageFile ? (
                                            <button
                                                onClick={() => fileInputRef.current?.click()}
                                                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border hover:bg-muted/50 transition-colors text-[12px] font-medium text-foreground"
                                            >
                                                <Images className="w-3.5 h-3.5 text-muted-foreground" />
                                                Upload
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => fileInputRef.current?.click()}
                                                className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors text-muted-foreground"
                                                title="Change image"
                                            >
                                                <ImageIcon className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>

                                    <button
                                        onClick={handleSend}
                                        disabled={!text.trim() || isGenerating}
                                        className="p-2 rounded-full bg-foreground text-background hover:opacity-90 transition-opacity disabled:opacity-20 disabled:cursor-not-allowed"
                                    >
                                        {isGenerating ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <ArrowUp className="w-4 h-4" />
                                        )}
                                    </button>
                                </div>
                            </div>
                            <p className="text-[10px] text-muted-foreground text-center mt-2">
                                Image prompts must comply with the <span className="underline cursor-pointer">Terms of Service</span>
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
