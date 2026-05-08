import { AnimatePresence, motion } from "framer-motion";
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useWindowSize } from "usehooks-ts";
import { codeArtifact } from "@/artifacts/code/client";
import { imageArtifact } from "@/artifacts/image/client";
import { sheetArtifact } from "@/artifacts/sheet/client";
import { textArtifact } from "@/artifacts/text/client";
import { pdfArtifact } from "@/artifacts/pdf/pdf_opener";
import { useArtifact } from "@/hooks/use-artifact";
import { ArtifactCloseButton } from "./artifact-close-button";
import { ArtifactActions } from "./artifact-actions";
import { LoaderIcon } from "./icons";

export const artifactDefinitions = [
  textArtifact,
  codeArtifact,
  imageArtifact,
  sheetArtifact,
  pdfArtifact,
];

export type ArtifactKind = (typeof artifactDefinitions)[number]["kind"];

export type UIArtifact = {
  title: string;
  documentId: string;
  kind: ArtifactKind;
  content: string;
  isVisible: boolean;
  status: "streaming" | "idle";
  boundingBox: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
};

/**
 * ArtifactPanel — the right-side panel that displays code, text,
 * spreadsheets, or images alongside the chat.
 *
 * Adapted from Vercel AI Chatbot template to work with Vite SPA
 * and FastAPI backend (no SWR, no Next.js API routes).
 */
function PureArtifactPanel() {
  const { artifact, setArtifact, metadata, setMetadata } = useArtifact();

  const [mode, setMode] = useState<"edit" | "diff">("edit");
  const [currentVersionIndex, setCurrentVersionIndex] = useState(0);
  const [versions, setVersions] = useState<{ content: string; createdAt: Date }[]>([]);

  const artifactContentRef = useRef<HTMLDivElement>(null);
  const userScrolledArtifact = useRef(false);

  const { width: windowWidth, height: windowHeight } = useWindowSize();
  const isMobile = windowWidth ? windowWidth < 768 : false;

  const isCurrentVersion =
    versions.length > 0 ? currentVersionIndex === versions.length - 1 : true;

  const artifactDefinition = artifactDefinitions.find(
    (d) => d.kind === artifact.kind
  );

  // Track content versions locally
  useEffect(() => {
    if (artifact.status === "idle" && artifact.content && artifact.documentId !== "init") {
      setVersions((prev) => {
        if (prev.length > 0 && prev[prev.length - 1].content === artifact.content) {
          return prev;
        }
        const next = [...prev, { content: artifact.content, createdAt: new Date() }];
        setCurrentVersionIndex(next.length - 1);
        return next;
      });
    }
  }, [artifact.content, artifact.status, artifact.documentId]);

  // Auto-scroll while streaming
  useEffect(() => {
    if (artifact.status !== "streaming") {
      userScrolledArtifact.current = false;
      return;
    }
    if (userScrolledArtifact.current) return;
    const el = artifactContentRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight });
  }, [artifact.status, artifact.content]);

  // Initialize artifact metadata — moved before early returns to comply with Rules of Hooks
  useEffect(() => {
    if (artifactDefinition && artifact.documentId !== "init" && artifactDefinition.initialize) {
      artifactDefinition.initialize({
        documentId: artifact.documentId,
        setMetadata,
      });
    }
  }, [artifact.documentId, artifactDefinition, setMetadata]);

  const saveContent = useCallback(
    (updatedContent: string, _debounce: boolean) => {
      setArtifact((prev) => ({ ...prev, content: updatedContent }));
    },
    [setArtifact]
  );

  function getDocumentContentById(index: number) {
    if (!versions[index]) return "";
    return versions[index].content;
  }

  const handleVersionChange = (type: "next" | "prev" | "toggle" | "latest") => {
    if (type === "latest") {
      setCurrentVersionIndex(Math.max(0, versions.length - 1));
      setMode("edit");
    }
    if (type === "toggle") {
      setMode((m) => (m === "edit" ? "diff" : "edit"));
    }
    if (type === "prev") {
      setCurrentVersionIndex((i) => Math.max(0, i - 1));
    }
    if (type === "next") {
      setCurrentVersionIndex((i) => Math.min(versions.length - 1, i + 1));
    }
  };

  // ─── Early returns — all hooks are above this point ──────────────────

  if (!artifactDefinition) return null;

  if (!artifact.isVisible) {
    if (isMobile) return null;
    return (
      <div
        className="h-dvh w-0 shrink-0 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
        data-testid="artifact-panel"
      />
    );
  }

  // Assign to uppercase variable for valid JSX component usage
  const ArtifactContent = artifactDefinition.content;

  const artifactPanel = (
    <>
      {/* Header bar */}
      <div className="flex h-[3.5rem] shrink-0 items-center justify-between border-b border-border/40 px-4 bg-background/80 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <ArtifactCloseButton />
          <div className="flex flex-col gap-0.5">
            <div className="text-sm font-semibold leading-tight tracking-tight">
              {artifact.title}
            </div>
            <div className="flex items-center gap-2">
              {artifact.status === "streaming" ? (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <div className="animate-spin">
                    <LoaderIcon size={12} />
                  </div>
                  Generating...
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  {artifact.kind === "code"
                    ? "Code"
                    : artifact.kind === "sheet"
                      ? "Spreadsheet"
                      : artifact.kind === "image"
                        ? "Image"
                        : artifact.kind === "pdf"
                          ? "PDF Document"
                          : "Document"}
                </div>
              )}
              {versions.length > 1 && (
                <div className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                  v{currentVersionIndex + 1}/{versions.length}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Artifact action buttons (undo/redo/copy) */}
        <ArtifactActions
          artifact={artifact}
          currentVersionIndex={currentVersionIndex}
          handleVersionChange={handleVersionChange}
          isCurrentVersion={isCurrentVersion}
          metadata={metadata}
          mode={mode}
          setMetadata={setMetadata}
        />
      </div>

      {/* Content area */}
      <div
        className="relative flex-1 overflow-y-auto bg-background custom-scrollbar"
        data-slot="artifact-content"
        onScroll={() => {
          const el = artifactContentRef.current;
          if (!el) return;
          const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          userScrolledArtifact.current = !atBottom;
        }}
        ref={artifactContentRef}
      >
        <ArtifactContent
          content={
            isCurrentVersion
              ? artifact.content
              : getDocumentContentById(currentVersionIndex)
          }
          currentVersionIndex={currentVersionIndex}
          getDocumentContentById={getDocumentContentById}
          isCurrentVersion={isCurrentVersion}
          isInline={false}
          isLoading={false}
          metadata={metadata}
          mode={mode}
          onSaveContent={saveContent}
          setMetadata={setMetadata}
          status={artifact.status}
          suggestions={[]}
          title={artifact.title}
        />
      </div>
    </>
  );

  // Mobile: full-screen overlay
  if (isMobile) {
    return (
      <motion.div
        animate={{
          opacity: 1,
          x: 0,
          y: 0,
          height: windowHeight,
          width: "100dvw",
          borderRadius: 0,
        }}
        className="fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background"
        data-testid="artifact-panel"
        exit={{ opacity: 0, scale: 0.95 }}
        initial={{
          opacity: 0,
          x: artifact.boundingBox.left,
          y: artifact.boundingBox.top,
          height: artifact.boundingBox.height,
          width: artifact.boundingBox.width,
          borderRadius: 50,
        }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      >
        {artifactPanel}
      </motion.div>
    );
  }

  // Desktop: side panel
  return (
    <motion.div
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: "55%", opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="flex h-dvh shrink-0 flex-col overflow-hidden border-l border-border/40 bg-background"
      data-testid="artifact-panel"
    >
      {artifactPanel}
    </motion.div>
  );
}

export const ArtifactPanel = memo(PureArtifactPanel);
