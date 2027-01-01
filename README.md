# @moritzbrantner/tables

React table primitives for both ordinary document-flow tables and large interactive data grids.

`tables` sits alongside `charts`, `maps`, and `diagrams`. It should make the simple case simpler than hand-written table markup while keeping virtualization, querying, selection, resizing, and server-driven state available when a dataset actually needs them. The package is self-contained: built-in table query semantics live in its own Rust core rather than an underlying visualization/query engine.

See [Table architecture](docs/architecture.md) for the canonical ownership, model, dependency, and non-goal decisions.

## Choose the smallest table that fits

| Need | Use |
| --- | --- |
| Results, reports, comparisons, benchmark output, small and medium tables | `Table` |
| Large row sets, wide operational data, selection, resizing, column menus | `VirtualTable` |
| Virtualized table with density presets | `DataTable` |
| Filtering/sorting without a renderer | `createTableModel` |

`Table` renders a native HTML `<table>` with natural height and horizontal containment. It deliberately does not opt into grid roles, a fixed viewport, or virtualization. `VirtualTable` is the heavier interactive surface and should be chosen when those capabilities pay for their complexity.

## Semantic table

For a result table like the analysis views in `collision-lab`, use the lightweight table entry point:

```sh
bun add @moritzbrantner/tables
```

```tsx
import { Table, type TableColumnDef } from "@moritzbrantner/tables/table";
import "@moritzbrantner/tables/table.css";

type Measurement = {
  algorithm: string;
  objects: number;
  tests: number;
};

const columns: TableColumnDef<Measurement>[] = [
  { accessor: "objects", align: "end", header: "Objects", id: "objects", width: 120 },
  { accessor: "algorithm", header: "Algorithm", id: "algorithm", minWidth: 180 },
  {
    accessor: "tests",
    align: "end",
    cell: ({ value }) => Number(value).toLocaleString(),
    header: "AABB tests",
    id: "tests",
    width: 160,
  },
];

export function ResultsTable({ rows }: { rows: Measurement[] }) {
  return (
    <Table
      ariaLabel="Collision benchmark results"
      columns={columns}
      minWidth="42rem"
      rowKey={(row) => `${row.objects}-${row.algorithm}`}
      rows={rows}
    />
  );
}
```

The semantic table accepts host classes, per-column classes, row classes, CSS widths, density presets, an optional caption, and an optional empty state. Its default stylesheet uses `--mb-table-*` custom properties and inherits host typography, so applications can theme it without a design-system dependency. Those properties default to the host's `--border`, `--muted`, `--muted-foreground`, `--card` and `--card-foreground` colors when they exist, so the table also follows a dark theme. The virtual table in `styles.css` uses the same tokens, plus `--ring` for focus, hover and selection and `--popover` for menus.

The semantic table fills the width of its container and adapts to that width, not to the screen:

- In a container narrower than 40rem, header text wraps between words, so short columns fit a phone before anything scrolls. Wider containers keep headers on one line.
- While columns are hidden past an edge, that edge is shaded. The shade uses CSS scroll-driven animations (Chrome 116, Safari 26, Firefox 159); older browsers scroll the same way without it.
- In a parent that takes its width from its content (an inline block, a popover without a width), give the table or the parent a width.

## Virtual table

The query-backed virtual/data-grid APIs are part of `@moritzbrantner/tables`; no separate query-engine package is required.

```sh
bun add @moritzbrantner/tables
```

```tsx
import { useState } from "react";
import {
  VirtualTable,
  type TableColumn,
  type TableState,
} from "@moritzbrantner/tables";
import "@moritzbrantner/tables/styles.css";

type Order = {
  customer: string;
  id: string;
  region: string;
  total: number;
};

const columns: TableColumn<Order>[] = [
  { accessor: "id", header: "Order", id: "id", sortable: true, sticky: "left", width: 120 },
  { accessor: "customer", header: "Customer", id: "customer", sortable: true, width: 220 },
  { accessor: "region", header: "Region", id: "region", width: 160 },
  {
    accessor: "total",
    align: "end",
    cell: ({ value }) => `$${Number(value).toLocaleString()}`,
    header: "Total",
    id: "total",
    sortable: true,
    width: 140,
  },
];

export function OrdersTable({ rows }: { rows: Order[] }) {
  const [state, setState] = useState<Partial<TableState<Order>>>({
    filter: { query: "" },
    selection: { selectedRowKeys: [] },
    sort: [],
  });

  return (
    <VirtualTable
      ariaLabel="Orders"
      columnMenu
      columnResizing
      columns={columns}
      height={560}
      onStateChange={({ state }) => setState(state)}
      rowKey="id"
      rows={rows}
      selectionMode="single"
      state={state}
    />
  );
}
```

## What It Provides

- `Table`: native semantic table for compact result sets and document flow.
- `VirtualTable`: fixed-height row virtualization with optional variable-width column virtualization.
- `DataTable`: a convenience virtual-table wrapper with compact and comfortable density presets.
- `createTableModel`: headless filtering and stable multi-column sorting using table-owned query semantics.
- `getFixedVirtualRange` and `getVariableVirtualRange`: standalone virtualization primitives.
- Row selection, column resizing, sticky columns, and column menus for the interactive grid surface.
- CSS variables and class names for host-app styling without a design-system dependency.

## Ownership

- `tables-core` owns built-in structured filtering, global search, stable multi-sort, source-index selection, and table-specific virtualization geometry.
- `tables-wasm` is a thin browser adapter over `tables-core`; it does not introduce a generic frame, layer, renderer, or dataset abstraction.
- TypeScript/React owns public component APIs, DOM semantics, accessibility, controlled state, events, and JavaScript callbacks such as custom predicates and accessors.
- The React entry points load the package-local Rust query kernel when available. SSR/bootstrap and unsupported environments retain the tested synchronous TypeScript compatibility path.

Custom `predicate` and `sortAccessor` functions remain JavaScript callbacks. Their results can be converted to typed columnar values for the Rust query operation; arbitrary functions are never serialized into Wasm.

In a combined query, `accessor` and `sortAccessor` receive the row's index in the original
`rows` snapshot. Filtering, sorting, and requesting a window do not renumber it. For example,
`sortAccessor: (_, index) => priorities[index]` can read a parallel column even when two rows
refer to the same object. A standalone `applyTableSort` uses the array supplied to that call.

## State API

Virtual-table state is controlled through `state`, seeded through `initialState`, and reported through `onStateChange`.

```tsx
const [state, setState] = useState<Partial<TableState<Order>>>({
  filter: { query: "berlin" },
  sort: [{ columnId: "total", direction: "desc" }],
});

<VirtualTable
  columns={columns}
  onStateChange={({ state }) => setState(state)}
  rowKey="id"
  rows={rows}
  state={state}
/>;
```

Each state field is controlled independently. If `state.sort` is supplied, sort is controlled. Column sizing, visibility, and order remain uncontrolled when their corresponding `state.columnSizing`, `state.columnVisibility`, or `state.columnOrder` fields are omitted.

## Manual Mode

Use `mode="manual"` when rows are already filtered, sorted, or paged by a server. Header and menu interactions still emit state changes, but the table does not locally reorder or filter `rows`.

```tsx
<VirtualTable
  columns={columns}
  filteredRowCount={serverFilteredCount}
  mode="manual"
  onStateChange={({ state }) => loadRows(state)}
  rowKey="id"
  rows={pageRows}
  state={state}
  totalRowCount={serverTotalCount}
/>;
```

## Selection, Resizing, and Sticky Columns

```tsx
const columns: TableColumn<Order>[] = [
  { accessor: "id", header: "Order", id: "id", sticky: "left", width: 120 },
  { accessor: "total", header: "Total", id: "total", sticky: "right", width: 140 },
];

<VirtualTable
  columnResizing
  columns={columns}
  rowKey="id"
  rows={rows}
  selectionMode="multiple"
/>;
```

Selection lives in `state.selection.selectedRowKeys`. Column widths live in `state.columnSizing`. In `multiple` mode a click replaces the selection, Ctrl/Cmd-click toggles a row and Shift-click selects a range; a tap on a touch screen toggles the row. Resizing clamps to `column.minWidth ?? 72` and `column.maxWidth ?? 640`.

## Row Index and Table Options

Pass `showRowIndex` to add a sticky, one-based row index on the left. The index header shows a columns icon and acts as the table-level options trigger. Its menu can show or hide columns, move them up or down, show all columns, and reset column order.

```tsx
<VirtualTable
  columns={columns}
  rowKey="id"
  rows={rows}
  showRowIndex
/>;
```

Column visibility lives in `state.columnVisibility`, where `false` hides a column. Display order lives in `state.columnOrder`; omitted column ids are appended in declaration order. Both fields use the same independently controlled state model as sorting, filtering, selection, and column sizing.

## Column Menus

Pass `columnMenu` to enable typed filtering. Sorting stays on the dedicated caret button for each sortable column. Clicking anywhere on a sortable heading sorts it. By default, filter menus open from the funnel button in the heading, right-click, or Shift+F10. On screens up to 480 pixels wide, menus open as a sheet at the bottom edge.

```tsx
<VirtualTable
  columnMenu={{ filter: true, trigger: "both" }}
  columns={columns}
  rowKey="id"
  rows={rows}
/>;
```

Columns infer their filter type from row values. Use `column.type` to force one of `string`, `number`, `date`, `boolean`, `json`, or `unknown`, and set `column.filterable = false` to hide filter controls for a column.

## Durable View State

Table-owned, non-sensitive view state can be serialized without coupling the package to a router. The versioned codec covers filtering, sorting, column visibility, order, and sizing. It deliberately excludes row selection, functions such as custom predicates, menu state, focus, scroll position, and resize gestures.

```tsx
import {
  decodeTableViewState,
  encodeTableViewState,
  tableStateToViewState,
  viewStateToTableState,
} from "@moritzbrantner/tables/view-state";

const params = new URLSearchParams(window.location.search);
const initialState = viewStateToTableState(decodeTableViewState(params.get("table")));

// After a table state change:
params.set("table", encodeTableViewState(tableStateToViewState(nextState)));
```

The encoded value is ordinary JSON designed to be stored as a `URLSearchParams` value. Column ids and filter strings do not rely on delimiter conventions, and decoding malformed or unknown-version input returns the default empty view state rather than throwing.

## Big Data Defaults

- Rows are windowed by scroll position, so rendering cost is tied to viewport size rather than row count.
- Columns can be windowed too, which keeps wide operational tables responsive.
- Built-in filtering/search/sorting is a coarse table operation backed by `tables-core` in the browser once the local Wasm kernel is loaded.
- Fine-grained scroll geometry remains cached TypeScript because measured JS↔Wasm crossing overhead is larger than the geometry computation itself.
- For server-side data, pass already processed rows and use `mode="manual"`.
- Do not virtualize a table merely because the capability exists; ordinary rendering is the default when the dataset is small enough.

## Migration Notes

- `filter` prop moved to `state.filter`.
- `sort` prop moved to `state.sort`.
- `defaultFilter` and `defaultSort` were replaced by `initialState`.
- `onFilterChange` and `onSortChange` were replaced by `onStateChange`.
- `TableFilter.filters` was renamed to `columnFilters`.
- `TableFilter.columns` was renamed to `queryColumnIds`.
- `TableSortState` is now an array of sort rules.

## Scripts

```sh
bun install
bun run dev
bun run test
bun run build
bun run verify
```

The example app includes multiple table scenarios, generates large deterministic datasets locally, and runs through the package aliases used during development. Use `bun run dev` for the playground, or `bun run build:examples:pages` to create a GitHub Pages-ready build under `dist-examples`.

## GitHub Pages

The example playground is deployed from `main` to [moritzbrantner.github.io/tables](https://moritzbrantner.github.io/tables/). The deployment workflow runs the same type-check, tests, and Pages-specific build used locally:

```sh
bun run check:pages
```

In the repository's **Settings → Pages**, select **GitHub Actions** as the deployment source. Pushes to `main` then publish the current example site.

## Release Checklist

```sh
bun install
bun run test
bun run build
bun run verify
bunx publint --pack bun --strict
bun run build:examples
```

## Standalone examples

The GitHub Pages playground intentionally uses demo-local controls rather than `@moritzbrantner/ui`. This keeps the examples representative of the published `@moritzbrantner/tables` package and its explicit integration boundaries.