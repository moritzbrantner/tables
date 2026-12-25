import { useSyncExternalStore } from "react";

import type { TableColumn } from "@moritzbrantner/tables";

const narrowQuery = "(max-width: 640px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(narrowQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** Whether the page is phone-sized. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(narrowQuery).matches);
}

/** Keeps the column that names the row in view while the others scroll sideways. */
export function pinColumn<TRow>(
  columns: readonly TableColumn<TRow>[],
  columnId: string,
  width?: number,
): TableColumn<TRow>[] {
  return columns.map((column) =>
    column.id === columnId
      ? { ...column, sticky: "left", width: width ?? column.width }
      : column,
  );
}
