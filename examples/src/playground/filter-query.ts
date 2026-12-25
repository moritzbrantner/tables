import type { TableColumn, TableFilter } from "@moritzbrantner/tables";

export function updateFilterQuery<TRow>(
  filter: TableFilter<TRow> | null,
  query: string,
): TableFilter<TRow> | null {
  const trimmedQuery = query.trim();
  const rest: TableFilter<TRow> = filter ? { ...filter } : {};
  delete rest.query;

  if (trimmedQuery) {
    return { ...rest, query };
  }

  const hasRemainingFilterState =
    Boolean(rest.predicate) ||
    Boolean(rest.columnFilters?.length) ||
    Boolean(rest.queryColumnIds?.length);

  return hasRemainingFilterState ? rest : null;
}

/** Searches the text columns only: numbers and dates are matched as stored, not as shown. */
export function searchTextColumns<TRow>(
  filter: TableFilter<TRow> | null,
  query: string,
  columns: readonly TableColumn<TRow>[],
): TableFilter<TRow> | null {
  const rest: TableFilter<TRow> = { ...filter };
  delete rest.queryColumnIds;
  const next = updateFilterQuery(rest, query);

  return next?.query
    ? {
        ...next,
        queryColumnIds: columns
          .filter((column) => column.type === "string")
          .map((column) => column.id),
      }
    : next;
}
