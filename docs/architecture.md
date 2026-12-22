# Table architecture

## Status

This document records the architecture already established on `main`. It replaces the historical uncertainty captured in issues #1 and #2.

## Product surfaces

`@moritzbrantner/tables` deliberately supports two rendering lanes:

- `Table` is the lightweight semantic surface for ordinary document-flow tables. It renders native table markup and stays independent from the interactive grid runtime.
- `VirtualTable` / `DataTable` is the interactive grid surface for large or wide operational datasets where virtualization, selection, resizing, filtering, sorting, sticky columns, and controlled state justify the extra machinery.

Consumers should choose the smallest surface that satisfies the use case. The semantic lane must not inherit interactive-grid dependencies merely to share implementation.

## Data lifetime

Data lifetime is independent from the rendering lane and processing mode.

- A static table receives an immutable row snapshot that does not change for the lifetime of the rendered view.
- A changing table receives successive immutable row snapshots as application data changes. Replacing the row snapshot must not reset table-owned view state such as column order, column visibility, sizing, filtering, sorting, or selection.
- `mode="client"` versus `mode="manual"` describes who owns filtering/sorting/query processing. It does not describe whether the underlying data is static or changing.
- Applications own fetching, polling, subscriptions, cache invalidation, and persistence. `tables` consumes the current snapshot and keeps presentation state independent from that snapshot.

Column identity is therefore stable and schema-oriented: visibility and order are keyed by column id, not by a particular row snapshot. The interactive table options may expose both pointer drag reordering and explicit move controls; both must resolve through the same deterministic ordering rule and must preserve sticky-column group boundaries.

## Ownership

- `tables-core` owns built-in table query semantics and table-specific hot-path kernels: structured filtering, global search, stable multi-sort, source-index selection, and the Rust-owned operations that have measured reasons to live there.
- `tables-wasm` is a thin browser adapter over `tables-core`; it is not a second semantic implementation.
- TypeScript headless modules own public state/model contracts and the synchronous compatibility implementation used for SSR/bootstrap or unsupported environments.
- React owns rendering, DOM/ARIA behavior, focus, interaction state, menus, selection gestures, resizing, and React-specific column render callbacks.
- Applications own fetching, authorization, domain formatting, routing/URL synchronization, and side effects.
- `@moritzbrantner/ui` may compose or theme tables but does not own fundamental table mechanics. `tables` has no reverse runtime dependency on `ui`.

## Canonical interactive model

The repository-owned model is canonical. TanStack Table is not the semantic authority for this package, and `@moritzbrantner/viz-engine` is no longer part of normal table processing.

The public interactive state contract is `TableState`: sorting, filtering, selection, column sizing, visibility, and ordering are independently controlled by property presence. `initialState` seeds uncontrolled fields and `onStateChange` reports complete proposed state transitions.

Durable view state remains storage-agnostic. Applications may serialize table-owned, non-sensitive state to URL parameters, local storage, or a backend without making `tables` responsible for persistence.

## Query boundary

Built-in query behavior belongs to `tables-core` and must remain deterministic across TypeScript compatibility and Rust/Wasm execution. Text order is the one part Rust does not decide: `src/text-order.ts` owns the `Intl.Collator`, the TypeScript path compares with it, and the Wasm adapter sends each text column's collation ranks as numbers. Rust sorts and compares those ranks for sorting and case-insensitive equality, so no collation library ships in Wasm. React presentation state such as column visibility and display order must not silently change filtering or sorting semantics unless the public query contract explicitly says so.

Custom JavaScript callbacks such as predicates or sort accessors remain adapter callbacks; arbitrary functions are never serialized into Wasm.

## Dependency direction

The lightweight `./table` subpath must remain independently consumable. Headless `./data` and `./virtualization` contracts should remain framework-independent and must not require React-specific render types. React entry points may depend inward on those contracts, never the reverse.

## Shared column and host contract

Both React surfaces share one small, React-free seam in `src/row.ts` (re-exported from `./data` and `./table`) and nothing else; grid-only concepts stay on `TableColumn`.

- **Row keys:** `rowKey` is a `TableRowKeyAccessor<TRow>`: a property whose value is `string | number`, or `(row, rowIndex) => string | number`. Values are preserved as-is (numbers stay numbers in selection state). Object-valued properties are a type error. `Table` falls back to the row index when `rowKey` is omitted; `VirtualTable` requires it.
- **Cell renderers:** `cell` receives one context object, `{ columnId, row, rowIndex, value }`, on both surfaces. Accessors, sort accessors, row keys and class-name callbacks stay positional because they are hot-path predicates.
- **Sort/filter defaults:** `isColumnSortable` / `isColumnFilterable` are the single source of truth. Both default to enabled; set `sortable: false` or `filterable: false` to hide the affordance. The model executes whatever `TableState` it is given; the flags never rewrite programmatic state.
- **Host props and refs:** `Table` forwards remaining props (including `ref`) to its container `<div>` and `tableProps` (including `ref`) to `<table>`. `VirtualTable`/`DataTable` forward remaining props (including `ref`, `className`, `style`, `data-*`) to the host `<section>`; the component's own `style` variables are merged on top.

### Migration from earlier commits

- `cell: (value, row, rowIndex) => …` becomes `cell: ({ value, row, rowIndex }) => …`.
- `RowKey<TRow>` (grid) and `TableRowKey<TRow>` (semantic) are replaced by `TableRowKeyAccessor<TRow>`; `TableRowKey` is now only the `string | number` value type.
- Grid columns without `sortable` are now sortable. Add `sortable: false` where a header must not sort; `sortable: true` is now redundant.

## Non-goals

Editing, formulas, pivot-table behavior, spreadsheet semantics, application data fetching, router ownership, and design-system theming are not part of the core table contract unless separately proposed.

## Change rule

Future changes must preserve these ownership boundaries or explicitly update this document in the same pull request. New features should prefer extending an existing semantic owner over adding parallel state models or processing layers.

## Prepared-query lifetime

`createTableQuerySession` is an optional, explicit result lifetime over immutable inputs, not a global query cache. Rust owns the immutable source-index result and full matching count. The Wasm adapter only packs requested windows; TypeScript resolves source indices against the original snapshot and controls disposal. A prepared result owns its indices independently of the column-index cache. One-off window queries remain available without imposing full-result retention on consumers that do not need repeated paging.

The example's controller owns query creation/replacement/disposal at command boundaries. Page offset changes read the existing result; they are not filter/sort changes. React renders independent result windows and does not become the query or invalidation authority.
