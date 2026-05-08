/**
 * Sheet artifact server handler — STUB.
 *
 * In the original Next.js template this ran server-side with the AI SDK.
 * In the Vite SPA + FastAPI architecture, sheet generation is handled
 * by the Python backend. This file is kept as a type-compatible stub
 * so client-side imports don't break.
 */

export const sheetDocumentHandler = {
  kind: "sheet" as const,
  onCreateDocument: async () => "",
  onUpdateDocument: async () => "",
};
