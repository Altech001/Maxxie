/**
 * ProseMirror plugin for inline suggestion decorations.
 */

import { Plugin, PluginKey } from "prosemirror-state";
import { DecorationSet } from "prosemirror-view";
import type { Node } from "prosemirror-model";
import type { Suggestion } from "@/lib/db/schema";

export interface UISuggestion extends Suggestion {
  selectionStart: number;
  selectionEnd: number;
}

export const suggestionsPluginKey = new PluginKey("suggestions");

export const suggestionsPlugin = new Plugin({
  key: suggestionsPluginKey,
  state: {
    init() {
      return {
        decorations: DecorationSet.empty,
        selected: null as string | null,
      };
    },
    apply(tr, value) {
      const meta = tr.getMeta(suggestionsPluginKey);
      if (meta) {
        return {
          decorations: meta.decorations ?? value.decorations,
          selected: meta.selected ?? value.selected,
        };
      }
      return {
        decorations: value.decorations.map(tr.mapping, tr.doc),
        selected: value.selected,
      };
    },
  },
  props: {
    decorations(state) {
      return this.getState(state)?.decorations ?? DecorationSet.empty;
    },
  },
});

/**
 * Project suggestion positions onto the current document.
 */
export function projectWithPositions(
  _doc: Node,
  suggestions: Suggestion[]
): UISuggestion[] {
  // Simplified: suggestions require server-side position tracking
  // which isn't available in our Vite SPA setup yet.
  return suggestions.map((s) => ({
    ...s,
    selectionStart: 0,
    selectionEnd: 0,
  }));
}
