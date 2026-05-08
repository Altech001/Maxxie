import { type ReactNode } from "react";

interface ArtifactProviderProps {
  children: ReactNode;
}

/**
 * ArtifactProvider wrapper.
 * Artifact state is managed globally via SWR in the useArtifact hook,
 * so this component simply renders its children.
 * Kept as a wrapper for future extensibility (e.g. cleanup on unmount).
 */
export function ArtifactProvider({ children }: ArtifactProviderProps) {
  return <>{children}</>;
}
