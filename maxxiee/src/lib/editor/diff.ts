import { Node, Schema } from "prosemirror-model";

export enum DiffType {
  Inserted = "inserted",
  Deleted = "deleted",
}

export function diffEditor(
  schema: Schema,
  oldDocJSON: any,
  newDocJSON: any
): Node {
  // Fallback: simply return the new document.
  // Real diffing requires a diffing algorithm (like diff-match-patch) and 
  // tree traversal to mark diff boundaries.
  try {
    return Node.fromJSON(schema, newDocJSON);
  } catch (e) {
    console.error("Error in diffEditor fallback:", e);
    // If the newDocJSON is completely broken, fallback to empty doc
    return Node.fromJSON(schema, {
      type: "doc",
      content: [{ type: "paragraph" }]
    });
  }
}
