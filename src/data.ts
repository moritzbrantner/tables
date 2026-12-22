import { getTableQueryKernel } from "./query-kernel";
import type { TableRowKey } from "./row";

export {
  getTableRowKey,
  type TableCellContext,
  type TableRowKey,
  type TableRowKeyAccessor,
  type TableRowKeyProperty,
} from "./row";

export type TableColumnAlign = "center" | "end" | "start";

export type TableColumnType = "boolean" | "date" | "json" | "number" | "string" | "unknown";

export type TableFilterOperator =
  | "between"
  | "contains"
  | "endsWith"
  | "equals"
  | "gt"
  | "gte"
  | "in"
  | "isNotNull"
  | "isNull"
  | "lt"
  | "lte"
  | "notEquals"
  | "startsWith";

export type TableColumnSticky = "left" | "right";

export type TableColumnFilter = {
  caseSensitive?: boolean;
  columnId: string;
  operator: TableFilterOperator;
  value?: string | number | boolean | Date | null | readonly unknown[];
};

export type TableDataColumn<TRow, TValue = unknown> = {
  align?: TableColumnAlign;
  ariaLabel?: string;
  /** Query callbacks receive the position in the input rows, before filtering or sorting. */
  accessor: keyof TRow | ((row: TRow, rowIndex: number) => TValue);
  className?: string;
  filterable?: boolean;
  filterOptions?: readonly string[];
  id: string;
  maxWidth?: number;
  minWidth?: number;
  resizable?: boolean;
  /** Pure sort value at the original input position. Invocation counts and order are unspecified. */
  sortAccessor?: (row: TRow, rowIndex: number) => string | number | boolean | Date | null;
  sortable?: boolean;
  sticky?: TableColumnSticky;
  type?: TableColumnType;
  width?: number;
};

export type TableSortDirection = "asc" | "desc";

export type TableSortRule = {
  columnId: string;
  direction: TableSortDirection;
};

export type TableSortState = readonly TableSortRule[];

export type TableFilter<TRow> = {
  columnFilters?: readonly TableColumnFilter[];
  predicate?: (row: TRow, rowIndex: number, query: string) => boolean;
  query?: string;
  queryColumnIds?: readonly string[];
};

export type TableSelectionState = {
  selectedRowKeys: readonly TableRowKey[];
};

export type TableColumnOrderState = readonly string[];
export type TableColumnSizingState = Record<string, number>;
export type TableColumnVisibilityState = Record<string, boolean>;

export type TableState<TRow> = {
  columnOrder?: TableColumnOrderState;
  columnSizing: TableColumnSizingState;
  columnVisibility?: TableColumnVisibilityState;
  filter: TableFilter<TRow> | null;
  selection: TableSelectionState;
  sort: TableSortState;
};

export type TableStateChangeType =
  | "columnOrder"
  | "columnSizing"
  | "columnVisibility"
  | "filter"
  | "selection"
  | "sort";

export type TableStateChange<TRow> = {
  state: TableState<TRow>;
  type: TableStateChangeType;
};

export type TableModelOptions<TRow> = {
  columns: readonly TableDataColumn<TRow>[];
  filter?: TableFilter<TRow> | null;
  locale?: string | readonly string[];
  rows: readonly TRow[];
  sort?: TableSortState;
};

export type TableModel<TRow> = {
  columns: readonly TableDataColumn<TRow>[];
  filteredRowCount: number;
  rows: readonly TRow[];
  sortedRowCount: number;
  totalRowCount: number;
};

const MAX_COLLATION_CACHE_ENTRIES = 512;
const MAX_LOCALE_COLLATOR_CACHE_ENTRIES = 16;
const defaultTableCollator = createTableCollator(undefined);
const tableCollatorsByLocale = new Map<string, Intl.Collator>();
const collationCacheByCollator = new WeakMap<
  Intl.Collator,
  { entries: Map<string, Map<string, number>>; size: number }
>();

export function createTableModel<TRow>({
  columns,
  filter,
  locale,
  rows,
  sort,
}: TableModelOptions<TRow>): TableModel<TRow> {
  const kernel = getTableQueryKernel();

  if (kernel && locale === undefined && !hasActivePredicate(filter)) {
    const result = kernel.queryTable(rows, columns, hasTableFilter(filter) ? filter : null, sort);
    const modelRows = rowsFromSourceIndices(rows, result.sourceIndices);

    return {
      columns,
      filteredRowCount: result.filteredRowCount,
      rows: modelRows,
      sortedRowCount: modelRows.length,
      totalRowCount: rows.length,
    };
  }

  // The split query path must carry original positions through filtering. Row
  // identity cannot recover them when the same object occurs more than once.
  const activeFilter = filter && hasTableFilter(filter) ? filter : null;
  const sourceIndices: number[] | undefined = activeFilter && sort?.some((rule) => {
    const column = columns.find((candidate) => candidate.id === rule.columnId);
    return column?.sortAccessor || typeof column?.accessor === "function";
  }) ? [] : undefined;
  const filteredRows = activeFilter
    ? filterTableRows(rows, columns, activeFilter, locale, sourceIndices)
    : Array.from(rows);
  const sortColumns = sourceIndices && filteredRows.length !== rows.length
    ? bindSourcePositions(columns, sourceIndices)
    : columns;
  const sortedRows = sort && sort.length > 0
    ? applyTableSort(filteredRows, sortColumns, sort, locale)
    : filteredRows;

  return {
    columns,
    filteredRowCount: filteredRows.length,
    rows: sortedRows,
    sortedRowCount: sortedRows.length,
    totalRowCount: rows.length,
  };
}

export function applyTableFilter<TRow>(
  rows: readonly TRow[],
  columns: readonly TableDataColumn<TRow>[],
  filter: TableFilter<TRow>,
  locale?: string | readonly string[],
): TRow[] {
  return filterTableRows(rows, columns, filter, locale);
}

function bindSourcePositions<TRow>(
  columns: readonly TableDataColumn<TRow>[],
  indices: readonly number[],
): TableDataColumn<TRow>[] {
  return columns.map((column) => {
    const { accessor, sortAccessor } = column;
    if (sortAccessor) {
      return { ...column, sortAccessor: (row, index) => sortAccessor(row, indices[index]) };
    }
    if (typeof accessor === "function") {
      return { ...column, accessor: (row, index) => accessor(row, indices[index]) };
    }
    return column;
  });
}

function filterTableRows<TRow>(
  rows: readonly TRow[],
  columns: readonly TableDataColumn<TRow>[],
  filter: TableFilter<TRow>,
  locale?: string | readonly string[],
  sourceIndices?: number[],
): TRow[] {
  const query = filter.query?.trim() ?? "";
  const structuredFilters = filter.columnFilters ?? [];

  if (!query && structuredFilters.length === 0) {
    return Array.from(rows);
  }

  const select = (matches: (row: TRow, index: number) => boolean) => {
    if (!sourceIndices) return rows.filter(matches);
    return rows.filter((row, index) => {
      if (!matches(row, index)) return false;
      sourceIndices.push(index);
      return true;
    });
  };
  const kernel = getTableQueryKernel();
  if (!kernel || locale !== undefined) {
    return select(createRowMatcher(columns, filter, locale));
  }

  const builtIn = kernel.queryTable(rows, columns, filter, []);
  if (!query || !filter.predicate) {
    return rowsFromSourceIndices(rows, builtIn.sourceIndices);
  }

  // Like the TypeScript matcher, predicates only supplement the built-in search.
  const included = new Set(builtIn.sourceIndices);
  const predicate = filter.predicate;
  const matches = (row: TRow, index: number) =>
    included.has(index) || (row !== undefined && predicate(row, index, filter.query ?? "") === true);
  if (structuredFilters.length === 0) {
    return select(matches);
  }

  const candidates = kernel.queryTable(rows, columns, { columnFilters: structuredFilters }, []);
  for (const index of candidates.sourceIndices) {
    if (matches(rows[index], index)) included.add(index);
  }
  return select((_, index) => included.has(index));
}

export function applyTableSort<TRow>(
  rows: readonly TRow[],
  columns: readonly TableDataColumn<TRow>[],
  sort: TableSortState,
  locale?: string | readonly string[],
): TRow[] {
  if (sort.length === 0) {
    return Array.from(rows);
  }

  const kernel = getTableQueryKernel();
  if (kernel && locale === undefined) {
    return rowsFromSourceIndices(rows, kernel.queryTable(rows, columns, null, sort).sourceIndices);
  }

  return applyTableSortTypeScript(rows, columns, sort, locale);
}

export function getColumnValue<TRow, TValue>(
  column: TableDataColumn<TRow, TValue>,
  row: TRow,
  rowIndex: number,
): TValue {
  if (typeof column.accessor === "function") {
    return column.accessor(row, rowIndex);
  }

  return row[column.accessor] as TValue;
}

/**
 * Sorting and filtering are interaction capabilities that default to enabled.
 * Set `sortable: false` / `filterable: false` to hide the affordances. The
 * model itself executes whatever state it is given; these flags do not
 * rewrite programmatic state.
 */
export function isColumnSortable(column: { sortable?: boolean }): boolean {
  return column.sortable !== false;
}

export function isColumnFilterable(column: { filterable?: boolean }): boolean {
  return column.filterable !== false;
}

export function getNextSortState(
  currentSort: TableSortState,
  columnId: string,
  multi = false,
): TableSortState {
  const currentRule = currentSort.find((rule) => rule.columnId === columnId);
  const nextRule = !currentRule
    ? {
        columnId,
        direction: "asc",
      } satisfies TableSortRule
    : currentRule.direction === "asc"
      ? {
          columnId,
          direction: "desc",
        } satisfies TableSortRule
      : null;

  if (!multi) {
    return nextRule ? [nextRule] : [];
  }

  const withoutColumn = currentSort.filter((rule) => rule.columnId !== columnId);

  return nextRule ? [...withoutColumn, nextRule] : withoutColumn;
}

export function compareTableValues(
  left: string | number | boolean | Date | null | undefined,
  right: string | number | boolean | Date | null | undefined,
  locale?: string | readonly string[],
): number {
  const leftValue = left instanceof Date ? left.getTime() : left;
  const rightValue = right instanceof Date ? right.getTime() : right;
  const leftNull = leftValue == null || Number.isNaN(leftValue);
  const rightNull = rightValue == null || Number.isNaN(rightValue);

  if (leftNull || rightNull) {
    return Number(leftNull) - Number(rightNull);
  }

  if (typeof leftValue === "number" && typeof rightValue === "number") {
    return leftValue === rightValue ? 0 : leftValue - rightValue;
  }

  if (typeof leftValue === "boolean" && typeof rightValue === "boolean") {
    return Number(leftValue) - Number(rightValue);
  }

  return compareCollatedStrings(getTableCollator(locale), String(leftValue), String(rightValue));
}

export function createDefaultTableState<TRow>(
  initialState?: Partial<TableState<TRow>>,
): TableState<TRow> {
  return {
    columnOrder: initialState?.columnOrder ?? [],
    columnSizing: initialState?.columnSizing ?? {},
    columnVisibility: initialState?.columnVisibility ?? {},
    filter: initialState?.filter ?? null,
    selection: initialState?.selection ?? { selectedRowKeys: [] },
    sort: initialState?.sort ?? [],
  };
}

export function mergeControlledTableState<TRow>(
  internalState: TableState<TRow>,
  controlledState: Partial<TableState<TRow>> | undefined,
): TableState<TRow> {
  return {
    columnOrder: hasControlledStateKey(controlledState, "columnOrder")
      ? controlledState.columnOrder ?? []
      : internalState.columnOrder ?? [],
    columnSizing: hasControlledStateKey(controlledState, "columnSizing")
      ? controlledState.columnSizing ?? {}
      : internalState.columnSizing,
    columnVisibility: hasControlledStateKey(controlledState, "columnVisibility")
      ? controlledState.columnVisibility ?? {}
      : internalState.columnVisibility ?? {},
    filter: hasControlledStateKey(controlledState, "filter")
      ? controlledState.filter ?? null
      : internalState.filter,
    selection: hasControlledStateKey(controlledState, "selection")
      ? controlledState.selection ?? { selectedRowKeys: [] }
      : internalState.selection,
    sort: hasControlledStateKey(controlledState, "sort")
      ? controlledState.sort ?? []
      : internalState.sort,
  };
}

export function hasControlledStateKey<TRow, TKey extends keyof TableState<TRow>>(
  state: Partial<TableState<TRow>> | undefined,
  key: TKey,
): state is Partial<TableState<TRow>> & Pick<TableState<TRow>, TKey> {
  return Boolean(state && Object.prototype.hasOwnProperty.call(state, key));
}

export function updateTableState<TRow, TKey extends keyof TableState<TRow>>(
  state: TableState<TRow>,
  key: TKey,
  value: TableState<TRow>[TKey],
): TableState<TRow> {
  return {
    ...state,
    [key]: value,
  };
}

function createRowMatcher<TRow>(
  columns: readonly TableDataColumn<TRow>[],
  filter: TableFilter<TRow>,
  locale?: string | readonly string[],
): (row: TRow, rowIndex: number) => boolean {
  const query = filter.query?.trim() ?? "";
  const structuredFilters = filter.columnFilters ?? [];
  const searchColumns = getFilterColumns(columns, filter.queryColumnIds);
  const collator = getTableCollator(locale);
  const normalizedQuery = normalizeCaseInsensitiveText(query, locale);
  const resolvedFilters = structuredFilters.map((columnFilter) => ({
    column: columns.find((candidate) => candidate.id === columnFilter.columnId),
    columnFilter,
  }));

  return (row, rowIndex) => {
    for (const { column, columnFilter } of resolvedFilters) {
      if (
        !column ||
        !matchesColumnFilter(getColumnValue(column, row, rowIndex), columnFilter, locale, collator)
      ) {
        return false;
      }
    }

    if (!normalizedQuery) {
      return true;
    }

    for (const column of searchColumns) {
      if (normalizeSearchText(getColumnValue(column, row, rowIndex), locale).includes(normalizedQuery)) {
        return true;
      }
    }

    return filter.predicate?.(row, rowIndex, filter.query ?? "") === true;
  };
}

function applyTableSortTypeScript<TRow>(
  rows: readonly TRow[],
  columns: readonly TableDataColumn<TRow>[],
  sort: TableSortState,
  locale?: string | readonly string[],
): TRow[] {
  const rules = sort.flatMap((rule) => {
    const column = columns.find((candidate) => candidate.id === rule.columnId);
    return column ? [{ column, direction: rule.direction }] : [];
  });

  if (rules.length === 0) {
    return Array.from(rows);
  }

  const collator = getTableCollator(locale);
  const allRulesUsePropertyAccessors = rules.every(
    (rule) => !rule.column.sortAccessor && typeof rule.column.accessor !== "function",
  );

  if (allRulesUsePropertyAccessors) {
    const sortedRows = Array.from(rows);
    sortedRows.sort((left, right) => {
      for (const rule of rules) {
        const accessor = rule.column.accessor as keyof TRow;
        const comparison = compareForSort(left[accessor], right[accessor], rule.direction, collator);
        if (comparison !== 0) {
          return comparison;
        }
      }

      return 0;
    });
    return sortedRows;
  }

  // Accessors may be expensive, so each (rule, row) value is read at most once,
  // and later rules are read only for rows that tie on the earlier ones.
  const unread = Symbol("unread");
  const valuesByRule: unknown[][] = rules.map(() => new Array(rows.length).fill(unread));
  const readValue = (ruleIndex: number, rowIndex: number) => {
    const values = valuesByRule[ruleIndex];
    let value = values[rowIndex];
    if (value === unread) {
      const { column } = rules[ruleIndex];
      const row = rows[rowIndex];
      value = column.sortAccessor
        ? column.sortAccessor(row, rowIndex)
        : getColumnValue(column, row, rowIndex);
      values[rowIndex] = value;
    }
    return value;
  };
  const rowIndices = Array.from(rows, (_, rowIndex) => rowIndex);

  rowIndices.sort((left, right) => {
    for (let ruleIndex = 0; ruleIndex < rules.length; ruleIndex += 1) {
      const comparison = compareForSort(
        readValue(ruleIndex, left),
        readValue(ruleIndex, right),
        rules[ruleIndex].direction,
        collator,
      );
      if (comparison !== 0) {
        return comparison;
      }
    }

    return left - right;
  });

  return rowIndices.map((rowIndex) => rows[rowIndex]);
}

function matchesColumnFilter(
  value: unknown,
  filter: TableColumnFilter,
  locale: string | readonly string[] | undefined,
  collator: Intl.Collator,
): boolean {
  const operator = filter.operator;
  if (operator === "isNull") {
    return value == null;
  }
  if (operator === "isNotNull") {
    return value != null;
  }
  if (operator === "equals") {
    return filterValuesEqual(value, filter.value, filter.caseSensitive === true, collator);
  }
  if (operator === "notEquals") {
    return !filterValuesEqual(value, filter.value, filter.caseSensitive === true, collator);
  }
  if (operator === "in") {
    return Array.isArray(filter.value) && filter.value.some((candidate) =>
      filterValuesEqual(value, candidate, filter.caseSensitive === true, collator),
    );
  }

  if (value instanceof Date || typeof value === "number") {
    const actual = value instanceof Date ? value.getTime() : value;
    return matchesNumericFilter(actual, filter);
  }

  if (typeof value === "boolean") {
    return matchesBooleanFilter(value, filter);
  }

  return matchesStringFilter(value, filter, locale);
}

function matchesNumericFilter(actual: number, filter: TableColumnFilter): boolean {
  const expected = toNumericValue(filter.value);
  switch (filter.operator) {
    case "equals":
      return expected !== null && actual === expected;
    case "notEquals":
      return expected === null || actual !== expected;
    case "gt":
      return expected !== null && actual > expected;
    case "gte":
      return expected !== null && actual >= expected;
    case "lt":
      return expected !== null && actual < expected;
    case "lte":
      return expected !== null && actual <= expected;
    case "between": {
      const [min, max] = Array.isArray(filter.value) ? filter.value : [];
      const minValue = toNumericValue(min);
      const maxValue = toNumericValue(max);
      return minValue !== null && maxValue !== null && actual >= minValue && actual <= maxValue;
    }
    case "in":
      return Array.isArray(filter.value) && filter.value.some((candidate) => toNumericValue(candidate) === actual);
    default:
      return false;
  }
}

function matchesBooleanFilter(actual: boolean, filter: TableColumnFilter): boolean {
  switch (filter.operator) {
    case "equals":
      return actual === filter.value;
    case "notEquals":
      return actual !== filter.value;
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(actual);
    default:
      return false;
  }
}

function matchesStringFilter(
  value: unknown,
  filter: TableColumnFilter,
  locale?: string | readonly string[],
): boolean {
  const actual = normalizeStringValue(value, filter.caseSensitive === true, locale);
  const expected = normalizeStringValue(filter.value, filter.caseSensitive === true, locale);

  switch (filter.operator) {
    case "contains":
      return actual.includes(expected);
    case "startsWith":
      return actual.startsWith(expected);
    case "endsWith":
      return actual.endsWith(expected);
    default:
      return false;
  }
}

function filterValuesEqual(
  left: unknown,
  right: unknown,
  caseSensitive: boolean,
  collator: Intl.Collator,
): boolean {
  if (left == null || right == null || Array.isArray(right)) {
    return left === right;
  }

  if (typeof left === "string" || typeof right === "string") {
    if (caseSensitive) {
      return typeof left === "string" && typeof right === "string"
        ? left === right
        : stringifyCellValue(left) === stringifyCellValue(right);
    }
    return compareCollatedStrings(
      collator,
      typeof left === "string" ? left : stringifyCellValue(left),
      typeof right === "string" ? right : stringifyCellValue(right),
    ) === 0;
  }

  return stringifyCellValue(left) === stringifyCellValue(right);
}

function compareForSort(
  left: unknown,
  right: unknown,
  direction: TableSortDirection,
  collator: Intl.Collator,
): number {
  const leftValue = left instanceof Date ? left.getTime() : left;
  const rightValue = right instanceof Date ? right.getTime() : right;
  const leftNull = leftValue == null || (typeof leftValue === "number" && !Number.isFinite(leftValue));
  const rightNull = rightValue == null || (typeof rightValue === "number" && !Number.isFinite(rightValue));

  if (leftNull || rightNull) {
    if (leftNull && rightNull) {
      return 0;
    }
    const nullsFirst = direction === "desc";
    return leftNull === nullsFirst ? -1 : 1;
  }

  let comparison = 0;

  if (typeof leftValue === "number" && typeof rightValue === "number") {
    comparison = leftValue === rightValue ? 0 : leftValue < rightValue ? -1 : 1;
  } else if (typeof leftValue === "boolean" && typeof rightValue === "boolean") {
    comparison = Number(leftValue) - Number(rightValue);
  } else {
    const leftString = typeof leftValue === "string" ? leftValue : stringifyCellValue(leftValue);
    const rightString = typeof rightValue === "string" ? rightValue : stringifyCellValue(rightValue);
    comparison = compareCollatedStrings(collator, leftString, rightString);
  }

  return direction === "asc" ? comparison : -comparison;
}

function getFilterColumns<TRow>(
  columns: readonly TableDataColumn<TRow>[],
  columnIds?: readonly string[],
): readonly TableDataColumn<TRow>[] {
  if (!columnIds || columnIds.length === 0) {
    return columns;
  }

  const enabled = new Set(columnIds);
  return columns.filter((column) => enabled.has(column.id));
}

function rowsFromSourceIndices<TRow>(rows: readonly TRow[], sourceIndices: readonly number[]): TRow[] {
  const materialized: TRow[] = [];
  for (const sourceIndex of sourceIndices) {
    const row = rows[sourceIndex];
    if (row !== undefined) {
      materialized.push(row);
    }
  }
  return materialized;
}

function hasTableFilter<TRow>(filter: TableFilter<TRow> | null | undefined): boolean {
  return Boolean(filter?.query?.trim() || (filter?.columnFilters?.length ?? 0) > 0);
}

function hasActivePredicate<TRow>(filter: TableFilter<TRow> | null | undefined): boolean {
  return Boolean(filter?.query?.trim() && filter.predicate);
}

function normalizeSearchText(
  value: unknown,
  locale?: string | readonly string[],
): string {
  return normalizeCaseInsensitiveText(
    typeof value === "string" ? value : stringifyCellValue(value),
    locale,
  );
}

function normalizeStringValue(
  value: unknown,
  caseSensitive: boolean,
  locale?: string | readonly string[],
): string {
  const string = typeof value === "string" ? value : stringifyCellValue(value);
  return caseSensitive ? string : normalizeCaseInsensitiveText(string, locale);
}

function normalizeCaseInsensitiveText(
  value: string,
  locale?: string | readonly string[],
): string {
  if (locale === undefined) {
    // ASCII without capital I has locale-independent lowercase mappings. Keep
    // Turkish/Azeri I, Unicode context rules, and explicit locale requests on
    // the existing locale-sensitive path; do not guess the host's locale.
    let localeIndependentAscii = true;
    for (let index = 0; index < value.length; index++) {
      const code = value.charCodeAt(index);
      if (code > 0x7f || code === 0x49) {
        localeIndependentAscii = false;
        break;
      }
    }
    if (localeIndependentAscii) {
      return value.toLowerCase();
    }
    return value.toLocaleLowerCase();
  }
  return value.toLocaleLowerCase(normalizeLocaleInput(locale));
}

function normalizeLocaleInput(locale?: string | readonly string[]) {
  return typeof locale === "string" || locale === undefined ? locale : [...locale];
}

function getTableCollator(locale?: string | readonly string[]) {
  if (locale === undefined) {
    return defaultTableCollator;
  }

  const key = typeof locale === "string"
    ? `string:${locale}`
    : `array:${JSON.stringify(locale)}`;
  const cached = tableCollatorsByLocale.get(key);
  if (cached) {
    return cached;
  }

  const collator = createTableCollator(locale);
  if (tableCollatorsByLocale.size >= MAX_LOCALE_COLLATOR_CACHE_ENTRIES) {
    tableCollatorsByLocale.clear();
  }
  tableCollatorsByLocale.set(key, collator);
  return collator;
}

function createTableCollator(locale?: string | readonly string[]) {
  return new Intl.Collator(normalizeLocaleInput(locale), {
    numeric: true,
    sensitivity: "base",
  });
}

function compareCollatedStrings(collator: Intl.Collator, left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  let cache = collationCacheByCollator.get(collator);
  if (!cache) {
    cache = { entries: new Map(), size: 0 };
    collationCacheByCollator.set(collator, cache);
  }

  const cached = cache.entries.get(left)?.get(right);
  if (cached !== undefined) {
    return cached;
  }

  const comparison = collator.compare(left, right);
  if (cache.size < MAX_COLLATION_CACHE_ENTRIES) {
    let forward = cache.entries.get(left);
    if (!forward) {
      forward = new Map();
      cache.entries.set(left, forward);
    }
    forward.set(right, comparison);

    let reverse = cache.entries.get(right);
    if (!reverse) {
      reverse = new Map();
      cache.entries.set(right, reverse);
    }
    reverse.set(left, -comparison);
    cache.size += 2;
  }

  return comparison;
}

function stringifyCellValue(value: unknown): string {
  if (value == null) {
    return "";
  }
  if (value instanceof Date) {
    return String(value.getTime());
  }
  if (Array.isArray(value)) {
    return `[${value.map(stringifyCellValue).join(",")}]`;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${key}:${stringifyCellValue(record[key])}`)
      .join(",")}}`;
  }
  return String(value);
}

function toNumericValue(value: unknown): number | null {
  if (value instanceof Date) {
    return value.getTime();
  }
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export {
  createTableWindowModel,
  type TableQueryWindow,
  type TableWindowModel,
  type TableWindowModelOptions,
} from "./query-window";

export { createTableQuerySession, type TableQuerySession } from "./query-session";
