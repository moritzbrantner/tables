import {
  createDefaultTableState,
  type TableColumn,
  type TableColumnFilter,
  type TableFilterOperator,
  type TableState,
} from "@moritzbrantner/tables";

import { Button } from "../demo-ui";
import { formatCount, formatDate } from "./data";
import { searchTextColumns } from "./filter-query";

const operatorText: Record<TableFilterOperator, string> = {
  between: "between",
  contains: "contains",
  endsWith: "ends with",
  equals: "is",
  gt: "is more than",
  gte: "is at least",
  in: "is",
  isNotNull: "is not empty",
  isNull: "is empty",
  lt: "is less than",
  lte: "is at most",
  notEquals: "is not",
  startsWith: "starts with",
};

function formatFilterValue(value: unknown): string {
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "number") return value.toLocaleString("en-US");
  return String(value ?? "");
}

function describeColumnFilter(filter: TableColumnFilter, label: string): string {
  const values = Array.isArray(filter.value) ? filter.value : [filter.value];
  const text = values
    .map(formatFilterValue)
    .filter(Boolean)
    .join(filter.operator === "between" ? " and " : " or ");
  return [label, operatorText[filter.operator], text].filter(Boolean).join(" ");
}

function getLabel<TRow>(columns: readonly TableColumn<TRow>[], columnId: string): string {
  const header = columns.find((column) => column.id === columnId)?.header;
  return typeof header === "string" ? header : columnId;
}

/** Drops search, filters and sorting; keeps the selection and the column layout. */
export function resetQuery<TRow>(state: TableState<TRow>): TableState<TRow> {
  const { filter, sort } = createDefaultTableState<TRow>();
  return { ...state, filter, sort };
}

/** How many rows are left, and every reason why, each removable on its own. */
export function TableStatus<TRow>({
  columns,
  matching,
  onChange,
  state,
  total,
}: {
  columns: readonly TableColumn<TRow>[];
  matching: number;
  onChange: (state: TableState<TRow>) => void;
  state: TableState<TRow>;
  total: number;
}) {
  const { filter, sort } = state;
  const columnFilters = filter?.columnFilters ?? [];
  const query = filter?.query?.trim();
  const chips = [
    ...(query
      ? [
          {
            id: "query",
            remove: () => onChange({ ...state, filter: searchTextColumns(filter, "", columns) }),
            text: `Search: ${query}`,
          },
        ]
      : []),
    ...columnFilters.map((columnFilter) => ({
      id: `filter-${columnFilter.columnId}`,
      remove: () => {
        const rest = columnFilters.filter((candidate) => candidate !== columnFilter);
        onChange({
          ...state,
          filter: searchTextColumns({ ...filter, columnFilters: rest }, filter?.query ?? "", columns),
        });
      },
      text: describeColumnFilter(columnFilter, getLabel(columns, columnFilter.columnId)),
    })),
    ...sort.map((rule, index) => ({
      id: `sort-${rule.columnId}`,
      remove: () =>
        onChange({ ...state, sort: sort.filter((candidate) => candidate !== rule) }),
      text: `${index === 0 ? "Sorted by" : "then by"} ${getLabel(columns, rule.columnId)}, ${
        rule.direction === "asc" ? "ascending" : "descending"
      }`,
    })),
  ];

  return (
    <div className="table-status">
      <p aria-live="polite" className="table-status__count" data-testid="row-count">
        {matching === total
          ? `${formatCount(total)} rows`
          : `${formatCount(matching)} of ${formatCount(total)} rows match`}
      </p>
      {chips.length > 0 ? (
        <>
          <ul aria-label="Active search, filters and sorting" className="chip-list">
            {chips.map((chip) => (
              <li key={chip.id}>
                <button
                  aria-label={`Remove ${chip.text}`}
                  className="chip"
                  onClick={chip.remove}
                  type="button"
                >
                  {chip.text}
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
          <Button onClick={() => onChange(resetQuery(state))}>Reset all</Button>
        </>
      ) : null}
    </div>
  );
}
