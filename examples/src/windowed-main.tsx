import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { VirtualTable, type TableColumn } from "@moritzbrantner/tables";
import { loadTableWasmKernel } from "@moritzbrantner/tables/wasm";
import { Button } from "./demo-ui";
import { SiteShell } from "./playground/site-shell";
import { TablePanel } from "./playground/table-panel";
import { createWindowedController, type WindowedView } from "./windowed-controller";
import "../../styles.css";
import "./styles.css";
import "./windowed.css";

type Row = { id: number; name: string; value: number };
const rows: Row[] = Array.from({ length: 100000 }, (_, id) => ({ id: id + 1, name: `Account ${id % 2000}`, value: (id * 7919) % 100000 }));
const columns: TableColumn<Row>[] = [
  { id: "id", accessor: "id", header: "ID", type: "number", align: "end", width: 96, sortable: false },
  { id: "name", accessor: "name", header: "Account", type: "string", width: 136, sortable: false },
  { id: "value", accessor: "value", header: "Value", type: "number", align: "end", width: 112, sortable: false, cell: ({ value }) => Number(value).toLocaleString("en-US") },
];
const pageSize = 100;
const rowKey = (row: Row) => row.id;
function readLocation(): WindowedView {
  const params = new URLSearchParams(location.search);
  const requested = Number(params.get("offset") ?? 0);
  return { offset: Number.isSafeInteger(requested) && requested >= 0 ? requested : 0,
    query: params.get("query") ?? "", descending: params.get("sort") !== "asc", reuse: params.get("mode") !== "window" };
}
function WindowedPage() {
  const [view, setView] = useState(readLocation);
  const currentView = useRef(view);
  // The controller is cheap and empty until the first command; never prepare a
  // query in render/useMemo or dispose a render-owned handle in effect cleanup.
  const [controller] = useState(() => createWindowedController(rows, columns, pageSize));
  const [result, setResult] = useState<ReturnType<typeof controller.read> | null>(null);
  const [backend, setBackend] = useState("Loading query engine");
  const refresh = useCallback((next: WindowedView) => {
    const page = controller.read(next);
    currentView.current = next;
    setView(next);
    setResult(page);
  }, [controller]);
  useEffect(() => {
    let live = true;
    refresh(currentView.current);
    void loadTableWasmKernel().then((kernel) => {
      if (!live) return;
      controller.dispose(); // Backend activation starts a new explicit lifetime.
      setBackend(kernel ? "Rust/Wasm" : "TypeScript compatibility");
      refresh(currentView.current);
    });
    const onPop = () => refresh(readLocation());
    window.addEventListener("popstate", onPop);
    return () => { live = false; window.removeEventListener("popstate", onPop); controller.dispose(); };
  }, [controller, refresh]);
  const change = (patch: Partial<WindowedView>) => {
    const next = { ...currentView.current, ...patch };
    const params = new URLSearchParams({ offset: String(next.offset), query: next.query,
      sort: next.descending ? "desc" : "asc", mode: next.reuse ? "session" : "window" });
    history.pushState(null, "", `?${params}`);
    refresh(next);
  };
  const model = result?.model;
  const firstRow = model && model.rows.length > 0 ? model.rowIndexOffset + 1 : 0;
  return <SiteShell page="windowed" title="Paged results" className="windowed-shell"
    description={<p>100,000 accounts, shown 100 at a time. The table receives one page of rows, but row numbers and totals count the whole result. The address keeps your search, order and page.</p>}>
    <div className="content-grid windowed-content">
      <TablePanel title="Accounts">
        <div className="windowed-toolbar">
          <label className="search-control windowed-search">Search accounts
            <input aria-label="Search accounts" className="demo-search-field" value={view.query}
              onChange={(event) => change({ query: event.target.value, offset: 0 })} />
          </label>
          <label className="search-control">Value order
            <select aria-label="Value order" className="demo-select" value={view.descending ? "desc" : "asc"}
              onChange={(event) => change({ descending: event.target.value === "desc", offset: 0 })}>
              <option value="desc">Highest first</option><option value="asc">Lowest first</option>
            </select>
          </label>
          <label className="search-control">Query lifetime
            <select aria-label="Query lifetime" className="demo-select" value={view.reuse ? "session" : "window"}
              onChange={(event) => change({ reuse: event.target.value === "session" })}>
              <option value="session">Keep result between pages</option><option value="window">Query again for each page</option>
            </select>
          </label>
          <div className="benchmark-actions">
            <Button disabled={!model || model.rowIndexOffset === 0}
              onClick={() => change({ offset: Math.max(0, (model?.rowIndexOffset ?? 0) - pageSize) })}>Previous page</Button>
            <Button disabled={!model || model.rowIndexOffset + model.rows.length >= model.filteredRowCount}
              onClick={() => change({ offset: (model?.rowIndexOffset ?? 0) + pageSize })}>Next page</Button>
          </div>
        </div>
        {model && <>
          <p aria-live="polite" className="windowed-count">
            {model.rows.length > 0
              ? `Accounts ${firstRow.toLocaleString("en-US")}–${(model.rowIndexOffset + model.rows.length).toLocaleString("en-US")} of ${model.filteredRowCount.toLocaleString("en-US")}`
              : "No accounts match"}
            {model.filteredRowCount < model.totalRowCount ? ` (searched ${model.totalRowCount.toLocaleString("en-US")})` : ""}
          </p>
          <VirtualTable ariaLabel="Windowed account results" columns={columns} rows={model.rows} rowKey={rowKey} mode="manual" height={440} rowHeight={32}
            totalRowCount={model.totalRowCount} filteredRowCount={model.filteredRowCount} sortedRowCount={model.sortedRowCount} rowIndexOffset={model.rowIndexOffset}
            emptyState={<div className="state-message"><p>No account name contains “{view.query}”.</p>
              <Button onClick={() => change({ query: "", offset: 0 })}>Clear search</Button></div>} />
        </>}
        <details className="details">
          <summary>How this page was queried</summary>
          <p role="status" data-testid="query-backend"
            data-query-revision={result?.revision ?? 0} data-page-reads={result?.pageReads ?? 0}>
            {backend} · {view.reuse ? "prepared query session" : "bounded one-off query"}
          </p>
          {model && <p data-testid="window-count">{model.rows.length} returned · {model.filteredRowCount.toLocaleString("en-US")} matching · offset {model.rowIndexOffset.toLocaleString("en-US")}</p>}
          <p>{view.reuse
            ? "The search and order run once. Turning a page reads from the kept result; a new search or order replaces it."
            : "Nothing is kept: every page runs the search again. This uses less memory and takes longer per page."}</p>
        </details>
      </TablePanel>
    </div>
  </SiteShell>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><WindowedPage /></StrictMode>);
