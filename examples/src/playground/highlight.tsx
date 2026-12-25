import { createContext, useContext } from "react";

/** The active search text. A context, so that typing does not replace the column definitions. */
export const HighlightContext = createContext("");

/** Cell text with every match of the active search marked. */
export function Highlight({ text }: { text: string }) {
  const query = useContext(HighlightContext).trim().toLowerCase();
  const parts: Array<{ match: boolean; start: number; text: string }> = [];
  const lowerText = text.toLowerCase();
  let position = 0;

  // Lowercasing can change the length of a few letters, which would shift the marks.
  if (query && lowerText.length === text.length) {
    let index = lowerText.indexOf(query);
    while (index >= 0) {
      if (index > position) {
        parts.push({ match: false, start: position, text: text.slice(position, index) });
      }
      position = index + query.length;
      parts.push({ match: true, start: index, text: text.slice(index, position) });
      index = lowerText.indexOf(query, position);
    }
  }
  if (position < text.length) {
    parts.push({ match: false, start: position, text: text.slice(position) });
  }

  return (
    <span className="cell-text">
      {parts.map((part) =>
        part.match ? <mark key={part.start}>{part.text}</mark> : part.text,
      )}
    </span>
  );
}
