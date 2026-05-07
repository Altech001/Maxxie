import { useState, type ReactNode } from "react";
import {
  ArtifactContext,
  initialArtifactData,
} from "@/hooks/use-artifact";
import type { UIArtifact } from "@/components/chat/artifact";

interface ArtifactProviderProps {
  children: ReactNode;
}

/**
 * Provides artifact state to the component tree.
 * Wraps the Chat page so artifact panel + chat area can share state.
 */
export function ArtifactProvider({ children }: ArtifactProviderProps) {
  const [artifact, setArtifact] = useState<UIArtifact>(initialArtifactData);
  const [metadata, setMetadata] = useState<any>(null);

  return (
    <ArtifactContext.Provider
      value={{ artifact, setArtifact, metadata, setMetadata }}
    >
      {children}
    </ArtifactContext.Provider>
  );
}
