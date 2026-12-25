import { useCallback, useMemo, useState, type ReactNode } from "react";

import {
  DataTable,
  VirtualTable,
  createDefaultTableState,
  type TableColumn,
  type TableModel,
  type TableState,
} from "@moritzbrantner/tables";
import {
  decodeTableViewState,
  encodeTableViewState,
  tableStateToViewState,
  viewStateToTableState,
} from "@moritzbrantner/tables/view-state";
import "../../../styles.css";

import {
  Button,
  ToggleGroup,
  ToggleGroupItem,
  Toolbar,
  ToolbarGroup,
  ToolbarSpacer,
} from "../demo-ui";
import { customerColumns, pipelineColumns } from "./columns";
import { createCustomerRows, createPipelineRows, formatCount } from "./data";
import { getExamplePage } from "./example-routing";
import { searchTextColumns } from "./filter-query";
import { HighlightContext } from "./highlight";
import type { PipelineRow, TableDensity } from "./model";
import { SearchControl } from "./search-control";
import { PipelineDetails, SelectionBar } from "./selection";
import { REPOSITORY_URL, SiteShell } from "./site-shell";
import { StatesPage } from "./states-page";
import { TablePanel } from "./table-panel";
import { TableStatus, resetQuery } from "./table-status";
import { pinColumn, useNarrow } from "./use-narrow";

const phoneAccountWidth = 184;
const pinnedPipelineColumns = pinColumn(pipelineColumns, "account");
const phonePipelineColumns = pinColumn(pipelineColumns, "account", phoneAccountWidth);
const pinnedCustomerColumns = pinColumn(customerColumns, "account");
const phoneCustomerColumns = pinColumn(customerColumns, "account", phoneAccountWidth);

export function App() {
  const page = getExamplePage();

  if (page === "dense") {
    return (
      <SiteShell
        description={
          <p>
            100,000 rows in the compact density: 36-pixel rows instead of 44. Only the rows on
            screen are in the page, so scrolling, search and sorting stay fast.
          </p>
        }
        page="dense"
        title="Dense data"
      >
        <DenseDataPage />
      </SiteShell>
    );
  }

  if (page === "wide") {
    return (
      <SiteShell
        description={
          <p>
            25,000 customers with 20 columns each. The account name stays pinned on the left while
            you scroll sideways; columns off screen are left out of the page, like rows.
          </p>
        }
        page="wide"
        title="Wide table"
      >
        <WideTablePage />
      </SiteShell>
    );
  }

  if (page === "states") {
    return (
      <SiteShell
        description={
          <p>What a table shows when there is nothing to list, or not yet: six situations to try.</p>
        }
        page="states"
        title="Table states"
      >
        <StatesPage />
      </SiteShell>
    );
  }

  return (
    <SiteShell
      description={
        <>
          <p>
            React components for tables: a plain one for short results, and a grid that scrolls,
            searches, filters, sorts and selects within 100,000 rows. Try the grid below; the other
            pages show one situation each.
          </p>
          <p>
            Not on the npm registry yet.{" "}
            <a href={`${REPOSITORY_URL}#readme`}>Read how to build and use it</a>.
          </p>
        </>
      }
      page="examples"
      title="Tables for React"
    >
      <OverviewPage />
    </SiteShell>
  );
}

function readUrlState(): TableState<PipelineRow> {
  const params = new URLSearchParams(window.location.search);
  return createDefaultTableState(
    viewStateToTableState<PipelineRow>(decodeTableViewState(params.get("table"))),
  );
}

function writeUrlState(state: TableState<PipelineRow>) {
  const url = new URL(window.location.href);
  url.searchParams.set("table", encodeTableViewState(tableStateToViewState(state)));
  window.history.replaceState(window.history.state, "", url);
}

function OverviewPage() {
  const rows = useMemo(() => createPipelineRows(50_000), []);
  const [state, setState] = useState(readUrlState);
  const [density, setDensity] = useState<TableDensity>("comfortable");
  const [matchingRows, setMatchingRows] = useState<readonly PipelineRow[]>(rows);
  const columns = useNarrow() ? phonePipelineColumns : pinnedPipelineColumns;
  const rowsById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const selectedRows = useMemo(
    () =>
      state.selection.selectedRowKeys.flatMap((key) => {
        const row = rowsById.get(String(key));
        return row ? [row] : [];
      }),
    [rowsById, state.selection],
  );
  const handleModelChange = useCallback(
    (model: TableModel<PipelineRow>) => setMatchingRows(model.rows),
    [],
  );
  const changeView = (nextState: TableState<PipelineRow>) => {
    setState(nextState);
    writeUrlState(nextState);
  };

  return (
    <div className="content-grid">
      <Toolbar aria-label="Search and density" className="table-toolbar" justify="between">
        <ToolbarGroup className="table-toolbar__search">
          <SearchControl
            label="Search pipeline"
            onChange={(query) =>
              changeView({ ...state, filter: searchTextColumns(state.filter, query, columns) })
            }
            placeholder="Account, owner, region…"
            value={state.filter?.query ?? ""}
          >
            <span className="keyboard-hint">
              press <kbd>/</kbd>
            </span>
          </SearchControl>
        </ToolbarGroup>
        <ToolbarSpacer />
        <ToolbarGroup>
          <DensityControl onChange={setDensity} value={density} />
        </ToolbarGroup>
      </Toolbar>

      <div className="split-layout">
        <TablePanel
          title="Sales pipeline"
          description="Click a heading to sort, Shift-click to add a second sort. The funnel filters a column, the button above the row numbers shows, hides and moves columns, and the edge of a heading resizes it."
        >
          <TableStatus
            columns={columns}
            matching={matchingRows.length}
            onChange={changeView}
            state={state}
            total={rows.length}
          />
          <SelectionBar
            matchingRows={matchingRows}
            onSelect={(selectedRowKeys) =>
              setState((current) => ({ ...current, selection: { selectedRowKeys } }))
            }
            selectedRows={selectedRows}
          />
          <HighlightContext value={state.filter?.query ?? ""}>
            <VirtualTable
              ariaLabel="Pipeline overview"
              columnMenu
              columnResizing
              columns={columns}
              emptyState={
                <NoMatches onReset={() => changeView(resetQuery(state))} total={rows.length} />
              }
              height="max(340px, min(620px, calc(100vh - 270px)))"
              onModelChange={handleModelChange}
              onStateChange={({ state: nextState, type }) => {
                if (type === "selection") {
                  setState(nextState);
                } else {
                  changeView(nextState);
                }
              }}
              rowHeight={density === "compact" ? 36 : 44}
              rowKey="id"
              rows={rows}
              selectionMode="multiple"
              showRowIndex
              state={state}
            />
          </HighlightContext>
        </TablePanel>

        <TablePanel
          title="Selected rows"
          description="Click a row to select it, Ctrl-click or Cmd-click to add one, Shift-click for a range. On a touch screen, each tap adds or removes a row."
        >
          <PipelineDetails rows={selectedRows} />
        </TablePanel>
      </div>
    </div>
  );
}

function DenseDataPage() {
  const rows = useMemo(() => createPipelineRows(100_000), []);
  const columns = useNarrow() ? phonePipelineColumns : pinnedPipelineColumns;

  return (
    <SearchableExample columns={columns} label="Search dense rows" rows={rows} title="Sales pipeline">
      {(tableProps) => (
        <DataTable
          {...tableProps}
          ariaLabel="Dense pipeline table"
          columnMenu
          columnResizing
          density="compact"
          height="max(340px, min(680px, calc(100vh - 250px)))"
          rowKey="id"
          selectionMode="multiple"
          showRowIndex
        />
      )}
    </SearchableExample>
  );
}

function WideTablePage() {
  const rows = useMemo(() => createCustomerRows(25_000), []);
  const columns = useNarrow() ? phoneCustomerColumns : pinnedCustomerColumns;

  return (
    <SearchableExample columns={columns} label="Search customers" rows={rows} title="Customers">
      {(tableProps) => (
        <VirtualTable
          {...tableProps}
          ariaLabel="Wide customer table"
          columnMenu
          columnResizing
          columnVirtualization
          height="max(340px, min(680px, calc(100vh - 250px)))"
          rowKey="id"
          selectionMode="multiple"
          showRowIndex
        />
      )}
    </SearchableExample>
  );
}

type SearchableTableProps<TRow> = Pick<
  Parameters<typeof VirtualTable<TRow>>[0],
  "columns" | "emptyState" | "onModelChange" | "onStateChange" | "rows" | "state"
>;

/** A search field, the active filters and one table that share their state. */
function SearchableExample<TRow>({
  children,
  columns,
  label,
  rows,
  title,
}: {
  children: (tableProps: SearchableTableProps<TRow>) => ReactNode;
  columns: readonly TableColumn<TRow>[];
  label: string;
  rows: readonly TRow[];
  title: string;
}) {
  const [state, setState] = useState<TableState<TRow>>(() => createDefaultTableState<TRow>());
  const [matching, setMatching] = useState(rows.length);
  const handleModelChange = useCallback(
    (model: TableModel<TRow>) => setMatching(model.rows.length),
    [],
  );

  return (
    <div className="content-grid">
      <div className="table-toolbar__search">
        <SearchControl
          label={label}
          onChange={(query) =>
            setState((current) => ({
              ...current,
              filter: searchTextColumns(current.filter, query, columns),
            }))
          }
          placeholder="Account, owner, region…"
          value={state.filter?.query ?? ""}
        />
      </div>
      <TablePanel title={title}>
        <TableStatus
          columns={columns}
          matching={matching}
          onChange={setState}
          state={state}
          total={rows.length}
        />
        <HighlightContext value={state.filter?.query ?? ""}>
          {children({
            columns,
            emptyState: (
              <NoMatches onReset={() => setState(resetQuery(state))} total={rows.length} />
            ),
            onModelChange: handleModelChange,
            onStateChange: ({ state: nextState }) => setState(nextState),
            rows,
            state,
          })}
        </HighlightContext>
      </TablePanel>
    </div>
  );
}

function NoMatches({ onReset, total }: { onReset: () => void; total: number }) {
  return (
    <div className="state-message">
      <p>No rows match. {formatCount(total)} rows are hidden by the search or filters above.</p>
      <Button onClick={onReset}>Reset all</Button>
    </div>
  );
}

function DensityControl({
  onChange,
  value,
}: {
  onChange: (density: TableDensity) => void;
  value: TableDensity;
}) {
  return (
    <ToggleGroup
      aria-label="Row height"
      className="density-control"
      onValueChange={(nextValue) => {
        if (nextValue) {
          onChange(nextValue as TableDensity);
        }
      }}
      role="group"
      type="single"
      value={value}
    >
      <ToggleGroupItem value="comfortable">Comfortable</ToggleGroupItem>
      <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
    </ToggleGroup>
  );
}
