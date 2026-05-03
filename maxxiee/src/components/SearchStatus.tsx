import { useEffect, useState } from "react";
import { Globe, Search, FileText, Sparkles, CheckCircle2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Stage = {
  label: string;
  icon: LucideIcon;
  duration: number;
};

const STAGES: Stage[] = [
  { label: "Connecting to the web", icon: Globe, duration: 1400 },
  { label: "Searching for top-rated movies", icon: Search, duration: 2200 },
  { label: "Reading sources", icon: FileText, duration: 2400 },
  { label: "Summarizing results", icon: Sparkles, duration: 2000 },
  { label: "Done", icon: CheckCircle2, duration: 1800 },
];

export const SearchStatus = () => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setIndex((i) => (i + 1) % STAGES.length);
    }, STAGES[index].duration);
    return () => clearTimeout(timeout);
  }, [index]);

  const stage = STAGES[index];
  const Icon = stage.icon;
  const isDone = stage.label === "Done";

  return (
    <div
      className="flex items-center gap-2 text-sm text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Icon
        className={`h-4 w-4 ${isDone ? "text-[hsl(var(--success))]" : "animate-pulse"}`}
        aria-hidden="true"
      />
      <span key={stage.label} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
        {stage.label}
      </span>
      {!isDone && (
        <span className="ml-1 inline-flex items-end gap-0.5" aria-hidden="true">
          <span className="h-1 w-1 rounded-full bg-current animate-dot-bounce [animation-delay:-0.3s]" />
          <span className="h-1 w-1 rounded-full bg-current animate-dot-bounce [animation-delay:-0.15s]" />
          <span className="h-1 w-1 rounded-full bg-current animate-dot-bounce" />
        </span>
      )}
    </div>
  );
};
