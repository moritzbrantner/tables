import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  VirtualTable,
  applyTableFilter,
  applyTableSort,
  createDefaultTableState,
  createTableServerQueryKey,
  type TableState,
} from "@moritzbrantner/tables";
import "../../styles.css";
import "./styles.css";

import { Button } from "./demo-ui";
import { pipelineColumns } from "./playground/columns";
import { createPipelineRows } from "./playground/data";
import { searchTextColumns } from "./playground/filter-query";
import type { PipelineRow } from "./playground/model";
import { SearchControl } from "./playground/search-control";
import { SiteShell } from "./playground/site-shell";
import { TablePanel } from "./playground/table-panel";
import { pinColumn, useNarrow } from "./playground/use-narrow";

const pageSize = 20;
const pinnedColumns = pinColumn(pipelineColumns, "account");
const phoneColumns = pinColumn(pipelineColumns, "account", 184);

function ServerWorkflowExample() {
  const columns = useNarrow() ? phoneColumns : pinnedColumns;
  const sourceRows = useMemo(() => createPipelineRows(240), []);
  const [state, setState] = useState<TableState<PipelineRow>>(() =>
    createDefaultTableState<PipelineRow>(),
  );
  const [offset, setOffset] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const serverResult = useMemo(() => {
    const filteredRows = state.filter
      ? applyTableFilter(sourceRows, pipelineColumns, state.filter)
      : [...sourceRows];
    const sortedRows = applyTableSort(filteredRows, pipelineColumns, state.sort);

    return {
      filteredRowCount: filteredRows.length,
      rowIndexOffset: offset,
      rows: sortedRows.slice(offset, offset + pageSize),
      sortedRowCount: sortedRows.length,
      totalRowCount: sourceRows.length,
    };
  }, [offset, sourceRows, state.filter, state.sort]);

  const queryKey = createTableServerQueryKey(state, { limit: pageSize, offset });
  const currentStart = serverResult.rows.length > 0 ? offset + 1 : 0;
  const currentEnd = offset + serverResult.rows.length;
  const canGoBack = offset > 0;
  const canGoForward = currentEnd < serverResult.sortedRowCount;

  const updateQuery = (query: string) => {
    setOffset(0);
    setState((current) => ({
      ...current,
      filter: searchTextColumns(current.filter, query, pipelineColumns),
    }));
  };

  return (
    <SiteShell
      description={
        <p>
          For data that stays on a server: the table reports the search, filters and sorting, your
          code fetches the rows. Here a small local function plays the server and returns 20 rows
          at a time.
        </p>
      }
      page="server"
      title="Server data"
    >
      <div className="content-grid" data-testid="server-workflow">
        <div className="table-toolbar demo-toolbar">
          <div className="table-toolbar__search">
            <SearchControl
              label="Search server rows"
              onChange={updateQuery}
              placeholder="Account, owner, region…"
              value={state.filter?.query ?? ""}
            />
          </div>
          <Button onClick={() => setRefreshing((current) => !current)}>
            {refreshing ? "Finish refresh" : "Simulate refresh"}
          </Button>
        </div>

        <TablePanel title="Sales pipeline">
          <p aria-live="polite" className="table-status__count" data-testid="server-window-status">
            {currentEnd > 0
              ? `Showing rows ${currentStart}–${currentEnd} of ${serverResult.sortedRowCount} matching`
              : "No rows match"}{" "}
            ({serverResult.totalRowCount} rows on the server)
          </p>

          <VirtualTable
            ariaLabel="Server-driven pipeline table"
            columnMenu
            columns={columns}
            filteredRowCount={serverResult.filteredRowCount}
            emptyState={
              <div className="state-message">
                <p>No rows match this search.</p>
                <Button
                  onClick={() => {
                    setOffset(0);
                    setState((current) => ({ ...current, filter: null }));
                  }}
                >
                  Clear search and filters
                </Button>
              </div>
            }
            height={520}
            loading={refreshing}
            loadingState="Refreshing server rows; current rows remain visible"
            mode="manual"
            onStateChange={({ state: nextState, type }) => {
              if (type === "filter" || type === "sort") {
                setOffset(0);
              }
              setState(nextState);
            }}
            rowIndexOffset={serverResult.rowIndexOffset}
            rowKey="id"
            rows={serverResult.rows}
            showRowIndex
            sortedRowCount={serverResult.sortedRowCount}
            state={state}
            totalRowCount={serverResult.totalRowCount}
          />
  
          <div className="benchmark-actions">
            <Button
              disabled={!canGoBack}
              onClick={() => setOffset((current) => Math.max(0, current - pageSize))}
            >
              Previous 20 rows
            </Button>
            <Button disabled={!canGoForward} onClick={() => setOffset((current) => current + pageSize)}>
              Next 20 rows
            </Button>
          </div>

          <details className="details">
            <summary>What the table asks the server for</summary>
            <p>
              This key describes the current request, so equal requests can share one cached answer.
            </p>
            <code data-testid="server-query-key">{JSON.stringify(queryKey)}</code>
          </details>
        </TablePanel>
      </div>
    </SiteShell>
  );
}

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root element");
}

createRoot(root).render(
  <StrictMode>
    <ServerWorkflowExample />
  </StrictMode>,
);
