/**
 * Editor utility functions for converting between ProseMirror documents
 * and plain text content.
 */

import type { Node } from "prosemirror-model";
import { EditorView, Decoration, DecorationSet } from "prosemirror-view";
import { documentSchema } from "./config";
import type { UISuggestion } from "./suggestions";

/**
 * Build a plain-text string from a ProseMirror document node.
 */
export function buildContentFromDocument(doc: Node): string {
  const parts: string[] = [];

  doc.forEach((block) => {
    if (block.type.name === "heading") {
      const prefix = "#".repeat(block.attrs.level || 1);
      parts.push(`${prefix} ${block.textContent}`);
    } else {
      parts.push(block.textContent);
    }
  });

  return parts.join("\n\n");
}

/**
 * Build a ProseMirror document from plain text content.
 */
export function buildDocumentFromContent(content: string): Node {
  const lines = content.split("\n");
  const nodes: Node[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);

    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      nodes.push(
        documentSchema.nodes.heading.create(
          { level },
          text ? documentSchema.text(text) : undefined
        )
      );
    } else if (line.trim() !== "") {
      nodes.push(
        documentSchema.nodes.paragraph.create(
          null,
          line ? documentSchema.text(line) : undefined
        )
      );
    }
  }

  if (nodes.length === 0) {
    nodes.push(documentSchema.nodes.paragraph.create());
  }

  return documentSchema.nodes.doc.create(null, nodes);
}

/**
 * Create ProseMirror decorations for suggestion highlights.
 */
export function createDecorations(
  suggestions: UISuggestion[],
  _view: EditorView
): DecorationSet {
  // Return empty decoration set - suggestions are a future feature
  return DecorationSet.empty;
}
