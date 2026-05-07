/**
 * ProseMirror document schema configuration.
 * Simplified version for Vite SPA that doesn't need full ProseMirror integration.
 */

import { Schema } from "prosemirror-model";
import { inputRules as createInputRules, textblockTypeInputRule } from "prosemirror-inputrules";
import type { EditorView } from "prosemirror-view";
import type { Transaction } from "prosemirror-state";

export const documentSchema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "inline*",
      toDOM: () => ["p", 0],
      parseDOM: [{ tag: "p" }],
    },
    heading: {
      attrs: { level: { default: 1 } },
      content: "inline*",
      group: "block",
      defining: true,
      toDOM: (node: any) => [`h${node.attrs.level}`, 0],
      parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
        tag: `h${level}`,
        attrs: { level },
      })),
    },
    text: { group: "inline" },
  },
  marks: {
    strong: {
      toDOM: () => ["strong", 0],
      parseDOM: [{ tag: "strong" }],
    },
    em: {
      toDOM: () => ["em", 0],
      parseDOM: [{ tag: "em" }],
    },
  },
});

export function headingRule(level: number) {
  return textblockTypeInputRule(
    new RegExp(`^(#{1,${level}})\\s$`),
    documentSchema.nodes.heading,
    () => ({ level })
  );
}

export function handleTransaction({
  transaction,
  editorRef,
  onSaveContent,
}: {
  transaction: Transaction;
  editorRef: React.MutableRefObject<EditorView | null>;
  onSaveContent: (content: string, debounce: boolean) => void;
}) {
  if (!editorRef.current) return;

  const newState = editorRef.current.state.apply(transaction);
  editorRef.current.updateState(newState);

  if (transaction.docChanged && !transaction.getMeta("no-save")) {
    const content = buildContentFromDocument(newState.doc);
    const shouldDebounce = !transaction.getMeta("no-debounce");
    onSaveContent(content, shouldDebounce);
  }
}
