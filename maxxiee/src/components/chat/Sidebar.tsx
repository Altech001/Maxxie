import { maxxieApi, type SearchResult } from '@/api/maxxieAgent';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  ArchiveRestoreIcon,
  CheckSquare,
  Flame,
  Flower,
  Moon,
  MoreVertical,
  PanelLeftOpen,
  Pencil,
  PenLine,
  PersonStandingIcon,
  Pin,
  Presentation,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  type LucideIcon
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ArtifactDialog from '../context/artifactdialog';
import CustomizeModal from './CustomizeModal';

export interface Conversation {
  id: string;
  title?: string;
  updated_at?: string;
  messages?: Array<{
    role: 'user' | 'assistant';
    content: string;
    file_urls?: string[];
    timestamp?: string;
  }>;
}

interface NavItem {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onPrefetch?: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string | string[]) => void;
  isOpen: boolean;
  onClose?: () => void;
  loading?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: (collapsed: boolean) => void;
}

export default function Sidebar({
  conversations,
  activeId,
  onSelect,
  onPrefetch,
  onNewChat,
  onDelete,
  isOpen,
  onClose,
  loading = false,
  isCollapsed,
  onToggleCollapse,
}: SidebarProps): React.JSX.Element {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = isCollapsed !== undefined ? isCollapsed : internalCollapsed;
  const setCollapsed = (val: boolean) => {
    if (onToggleCollapse) onToggleCollapse(val);
    else setInternalCollapsed(val);
  };
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const theme = localStorage.getItem('theme');
    if (theme === 'dark' || (!theme && document.documentElement.classList.contains('dark'))) {
      document.documentElement.classList.add('dark');
      setIsDark(true);
    } else if (theme === 'light') {
      document.documentElement.classList.remove('dark');
      setIsDark(false);
    }
  }, []);

  const toggleDarkMode = () => {
    if (isDark) {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
      setIsDark(false);
    } else {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
      setIsDark(true);
    }
  };

  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('maxxie_pinned') || '[]'); } catch { return []; }
  });
  const [customTitles, setCustomTitles] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem('maxxie_titles') || '{}'); } catch { return {}; }
  });
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  useEffect(() => {
    localStorage.setItem('maxxie_pinned', JSON.stringify(pinnedIds));
  }, [pinnedIds]);

  useEffect(() => {
    localStorage.setItem('maxxie_titles', JSON.stringify(customTitles));
  }, [customTitles]);

  const togglePin = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setPinnedIds(prev => prev.includes(id) ? prev.filter(p => p !== id) : [...prev, id]);
  };

  const startRename = (id: string, currentTitle: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(id);
    setEditValue(customTitles[id] || currentTitle);
  };

  const saveRename = (id: string) => {
    setCustomTitles(prev => ({ ...prev, [id]: editValue.trim() }));
    setEditingId(null);
  };

  const toggleSelect = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    onDelete(Array.from(selectedIds));
    setSelectedIds(new Set());
    setIsSelectMode(false);
  };

  const sortedConversations = useMemo(() => {
    return [...conversations].sort((a, b) => {
      const aPinned = pinnedIds.includes(a.id);
      const bPinned = pinnedIds.includes(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return 0;
    });
  }, [conversations, pinnedIds]);

  // ── Search ──
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!value.trim()) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const data = await maxxieApi.searchHistory(value, 8);
        setSearchResults(data.results);
      } catch {
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 400);
  };

  const navItems: NavItem[] = [
    {
      icon: PenLine,
      label: 'New Chat',
      onClick: () => {
        if (location.pathname !== '/') {
          navigate('/');
        }
        onNewChat();
        onClose?.();
      },
    },
    {
      icon: Flower, label: 'New Image', onClick: () => {
        if (location.pathname !== '/create') {
          navigate('/create');
        }
        onClose?.();
      }
    },
    {
      icon: Presentation, label: 'Create Slides', onClick: () => {
        if (location.pathname !== '/slides') {
          navigate('/slides');
        }
        onClose?.();
      }
    },
  ];

  /* ── COLLAPSED (icon-only) sidebar ── */
  if (collapsed) {
    return (
      <TooltipProvider delayDuration={150}>
        <aside className="hidden lg:flex flex-col items-center w-[56px] border-r border-sidebar-border bg-background h-full py-3 gap-1 shrink-0">
          <div className="w-7 h-7 rounded-full flex items-center justify-center mb-2">
            <img src='/logo.png' alt="logo" className='w-7 h-7 object-cover rounded-full' />
          </div>

          {navItems.map(({ icon: Icon, label, onClick }) => (
            <Tooltip key={label}>
              <TooltipTrigger asChild>
                <button
                  onClick={onClick}
                  className="w-9 h-9 flex items-center justify-center rounded text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
                >
                  <Icon className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <p>{label}</p>
              </TooltipContent>
            </Tooltip>
          ))}

          <div className="flex-1" />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => setCollapsed(false)}
                className="w-9 h-9 flex items-center justify-center rounded text-muted-foreground hover:bg-sidebar-accent transition-colors"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <p>Expand sidebar</p>
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent transition-colors">
                <Settings className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <p>Settings</p>
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button className="w-9 h-9 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-sidebar-accent transition-colors">
                <ShieldCheck className="w-4 h-4 text-green-500" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">
              <p>Privacy</p>
            </TooltipContent>
          </Tooltip>
        </aside>
      </TooltipProvider>
    );
  }

  /* ── EXPANDED sidebar ── */
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/30 z-40 lg:hidden" onClick={onClose} />
      )}

      <aside
        className={`
          fixed lg:static inset-y-0 left-0 z-50
          w-[260px] shrink-0 border-r border-sidebar-border
          flex flex-col h-full bg-background
          transition-transform duration-200
          ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Logo + collapse */}
        <div className="px-4 pt-4 pb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full flex items-center justify-center">
              <img src='/logo.png' alt="logo" className='w-7 h-7 object-cover' />
            </div>
            <span className="text-[14px] font-semibold text-sidebar-foreground">Maxxie</span>
          </div>
          <button
            onClick={() => setCollapsed(true)}
            className="hidden lg:flex p-1.5 rounded text-muted-foreground hover:bg-sidebar-accent transition-colors"
            title="Hide sidebar crtl + h"
          >
            <img src="/image.png" alt="" className='w-5 h-5 rounded-full dark:invert' />
          </button>
        </div>

        {/* Nav actions */}
        <div className="px-2 py-1 space-y-0.5">
          {navItems.map(({ icon: Icon, label, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded text-[13px] font-semibold text-sidebar-foreground hover:bg-sidebar-accent transition-colors"
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* Search bar */}
        <div className="px-3 py-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={e => handleSearchChange(e.target.value)}
              placeholder="Search conversations..."
              className="w-full bg-transparent border border-border focus:border-primary/50 rounded pl-8 pr-3 py-1.5 text-[12px] outline-none placeholder:text-muted-foreground/60 transition-colors"
            />
          </div>
        </div>

        {/* Search results */}
        {searchQuery.trim() && (
          <div className="px-2 pb-2">
            {isSearching ? (
              <p className="text-[11px] text-muted-foreground px-3 py-2">Searching...</p>
            ) : searchResults.length === 0 ? (
              <p className="text-[11px] text-muted-foreground px-3 py-2">No results</p>
            ) : (
              <div className="space-y-0.5">
                <span className="text-[10px] text-muted-foreground px-3 font-medium">Results</span>
                {searchResults.map((r, i) => (
                  <button
                    key={`${r.session_id}-${r.message_id}-${i}`}
                    onMouseEnter={() => onPrefetch?.(r.session_id)}
                    onClick={() => {
                      if (location.pathname !== '/') {
                        navigate(`/?session=${r.session_id}`);
                      } else {
                        onSelect(r.session_id);
                      }
                      setSearchQuery('');
                      setSearchResults([]);
                      onClose?.();
                    }}
                    className="w-full text-left px-3 py-2 rounded hover:bg-sidebar-accent/60 transition-colors"
                  >
                    <p className="text-[12px] text-foreground truncate overflow-hidden">{r.content_preview}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      {r.role} · {Math.round(r.score * 100)}% match
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Chats header */}
        <div className="px-4 pt-2 pb-1 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-muted-foreground tracking-wider">
            {isSelectMode ? `${selectedIds.size} Selected` : 'Chats'}
          </span>
          {isSelectMode ? (
            <div className="flex gap-2">
              <button onClick={handleBulkDelete} className="text-destructive hover:text-red-600 text-[11px] font-medium transition-colors">Delete</button>
              <button onClick={() => { setIsSelectMode(false); setSelectedIds(new Set()); }} className="text-muted-foreground hover:text-foreground text-[11px] transition-colors">Cancel</button>
            </div>
          ) : (
            <button onClick={() => setIsSelectMode(true)} className="p-1 rounded hover:bg-sidebar-accent transition-colors text-muted-foreground">
              <CheckSquare className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Conversations list */}
        <ScrollArea className="flex-1 px-2">
          <div className="space-y-0.5 pb-4">

            {/* ── Skeleton loading state ── */}
            {loading ? (
              Array.from({ length: 7 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 px-3 py-2.5 rounded animate-pulse"
                >
                  <div
                    className="h-2.5 bg-muted-foreground/15 rounded-full"
                    style={{ width: `${45 + (i % 4) * 13}%` }}
                  />
                </div>
              ))
            ) : (

              /* ── Actual conversations ── */
              sortedConversations.map((conv) => {
                const isPinned = pinnedIds.includes(conv.id);
                const isSelected = selectedIds.has(conv.id);
                const displayTitle = customTitles[conv.id] || conv.title || 'New Chat';

                return (
                  <div
                    key={conv.id}
                    onMouseEnter={() => onPrefetch?.(conv.id)}
                    onClick={() => {
                      if (isSelectMode) {
                        toggleSelect(conv.id);
                      } else {
                        if (activeId === conv.id) {
                          onClose?.();
                          return;
                        }
                        if (location.pathname !== '/') {
                          navigate(`/?session=${conv.id}`);
                        } else {
                          onSelect(conv.id);
                        }
                        onClose?.();
                      }
                    }}
                    className={`
                      group flex items-center gap-2 px-3 py-2 rounded cursor-pointer text-[13px] transition-colors overflow-hidden
                      ${activeId === conv.id && !isSelectMode
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                        : 'text-sidebar-foreground hover:bg-sidebar-accent/60'
                      }
                      ${isSelected ? 'bg-primary/10 border border-primary/30' : 'border border-transparent'}
                    `}
                  >
                    {/* Select checkbox */}
                    {isSelectMode && (
                      <div className={`w-3.5 h-3.5 mr-1 rounded shrink-0 border flex items-center justify-center ${isSelected ? 'bg-primary border-primary text-white' : 'border-muted-foreground/40'}`}>
                        {isSelected && (
                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    )}

                    {/* Rename input */}
                    {editingId === conv.id ? (
                      <input
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={() => saveRename(conv.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveRename(conv.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-1 bg-background border border-border rounded px-1.5 py-0.5 text-[12px] outline-none"
                      />
                    ) : (
                      /* ── Title row — w-0 + flex-1 forces truncation ── */
                      <div className="flex items-center w-0 flex-1 min-w-0 overflow-hidden">
                        {isPinned && (
                          <Pin className="w-3 h-3 text-primary shrink-0 mr-1.5 fill-primary/20" />
                        )}
                        <span className="truncate flex-1 text-[13px] leading-snug">
                          {displayTitle}
                        </span>
                      </div>
                    )}

                    {/* Context menu */}
                    {!isSelectMode && editingId !== conv.id && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            onClick={(e: React.MouseEvent) => e.stopPropagation()}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-sidebar-accent transition-opacity shrink-0 ml-auto"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 rounded-xl shadow-lg p-1">
                          <DropdownMenuItem
                            onClick={(e) => togglePin(conv.id, e)}
                            className="rounded-lg gap-3 py-2 text-[13px] cursor-pointer"
                          >
                            <Pin className="w-4 h-4 text-muted-foreground" />
                            {isPinned ? 'Unpin' : 'Pin'}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => startRename(conv.id, displayTitle, e)}
                            className="rounded gap-3 py-2 text-[13px] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-muted-foreground" /> Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => { e.stopPropagation(); setIsSelectMode(true); toggleSelect(conv.id, e); }}
                            className="rounded gap-3 py-2 text-[13px] cursor-pointer"
                          >
                            <CheckSquare className="w-4 h-4 text-muted-foreground" /> Select
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="rounded-lg gap-3 py-2 text-[13px] cursor-pointer text-destructive focus:text-destructive"
                            onClick={(e) => { e.stopPropagation(); onDelete(conv.id); }}
                          >
                            <Flame className="w-4 h-4" /> Delete Chat
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>

        {/* Footer */}
        <div className="border-t border-sidebar-border px-4 py-3 space-y-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-full flex items-center gap-2 text-[13px] text-sidebar-foreground hover:bg-sidebar-accent rounded px-2 py-1.5 transition-colors">
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
                <span className="ml-auto text-[10px] font-bold text-primary">Beta Mode</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              side="top"
              align="start"
              className="w-52 rounded-xl shadow-lg p-1 mb-1"
            >
              <DropdownMenuItem
                className="rounded-lg gap-3 py-2.5 text-[13px] cursor-pointer"
                onClick={() => navigate('/profile')}
              >
                <PersonStandingIcon className="w-4 h-4 text-muted-foreground" /> Profile
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-lg gap-3 py-2.5 text-[13px] cursor-pointer"
                onClick={(e) => { e.preventDefault(); toggleDarkMode(); }}
              >
                {isDark
                  ? <Sun className="w-4 h-4 text-muted-foreground" />
                  : <Moon className="w-4 h-4 text-muted-foreground" />
                }
                {isDark ? 'Light Mode' : 'Dark Mode'}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-lg gap-3 py-2.5 text-[13px] cursor-pointer"
                onClick={() => setCustomizeOpen(true)}
              >
                <ShieldCheck className="w-4 h-4 text-muted-foreground" /> Customizer
              </DropdownMenuItem>
              <DropdownMenuItem
                className="rounded-lg gap-3 py-2.5 text-[13px] cursor-pointer"
                onClick={() => setArtifactsOpen(true)}
              >
                <ArchiveRestoreIcon className="w-4 h-4 text-muted-foreground" /> Artifacts
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <CustomizeModal open={customizeOpen} onClose={() => setCustomizeOpen(false)} />
      <ArtifactDialog open={artifactsOpen} onClose={() => setArtifactsOpen(false)} />
    </>
  );
}
