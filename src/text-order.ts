/**
 * The one text order of built-in queries: natural ("Item 2" before "Item 10"),
 * ignoring case and accents. The TypeScript path compares with this collator. The
 * Wasm path sorts the ranks below, so Rust needs no collation library and both
 * paths agree by construction.
 */
export function createTableCollator(locale?: string | string[]): Intl.Collator {
  return new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
}

export const defaultTableCollator = createTableCollator();

export type TextRanks = {
  /** Rank per value; texts that compare equal share a rank. Null for null values. */
  ranks: readonly (number | null)[];
  /** Rank shared by every value equal to the text, or -1 when there is none. */
  rankOf(text: string): number;
};

export function rankTexts(values: readonly (string | null)[]): TextRanks {
  const rankByText = new Map<string, number>();
  for (const value of values) {
    if (value !== null) {
      rankByText.set(value, 0);
    }
  }

  const ordered = Array.from(rankByText.keys()).sort(defaultTableCollator.compare);
  let rank = 0;
  for (let index = 0; index < ordered.length; index += 1) {
    if (index > 0 && defaultTableCollator.compare(ordered[index - 1], ordered[index]) !== 0) {
      rank += 1;
    }
    rankByText.set(ordered[index], rank);
  }

  return {
    ranks: Array.from(values, (value) => value === null ? null : rankByText.get(value)!),
    rankOf(text) {
      const known = rankByText.get(text);
      if (known !== undefined) {
        return known;
      }

      let low = 0;
      let high = ordered.length - 1;
      while (low <= high) {
        const middle = (low + high) >>> 1;
        const comparison = defaultTableCollator.compare(ordered[middle], text);
        if (comparison === 0) {
          return rankByText.get(ordered[middle])!;
        }
        if (comparison < 0) {
          low = middle + 1;
        } else {
          high = middle - 1;
        }
      }
      return -1;
    },
  };
}
