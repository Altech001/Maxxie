/**
 * Database query stubs.
 * In the Vite SPA, we don't have server-side DB access.
 * These return empty defaults so artifact components can function.
 */

import type { Suggestion } from "@/lib/db/schema";

export async function getSuggestionsByDocumentId({
  documentId: _documentId,
}: {
  documentId: string;
}): Promise<Suggestion[]> {
  // In our architecture the FastAPI backend handles storage.
  // Suggestions are not yet backed by an API endpoint,
  // so we return an empty array.
  return [];
}
