import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  DataTable,
  Table,
  VirtualTable,
  type TableColumnDef,
  type TableFilter,
} from "@moritzbrantner/tables";
import "../../styles.css";
import "../../table.css";
import {
  ToggleGroup,
  ToggleGroupItem,
  Toolbar,
  ToolbarGroup,
  ToolbarSpacer,
} from "./demo-ui";
import { customerColumns, pipelineColumns } from "./playground/columns";
import {
  createAuditRows,
  createCustomerRows,
  createPipelineRows,
  formatCurrency,
  formatDate,
} from "./playground/data";
import { searchTextColumns } from "./playground/filter-query";
import { HighlightContext } from "./playground/highlight";
import { SearchControl } from "./playground/search-control";
import { SiteShell } from "./playground/site-shell";
import { TablePanel } from "./playground/table-panel";
import { pinColumn, useNarrow } from "./playground/use-narrow";
import type { AuditRow, PipelineRow, TableDensity } from "./playground/model";
import "./styles.css";

const semanticColumns: TableColumnDef<PipelineRow>[] = [
  { accessor: "account", header: "Account", id: "account", minWidth: 180 },
  { accessor: "owner", header: "Owner", id: "owner", minWidth: 140 },
  { accessor: "stage", header: "Stage", id: "stage", minWidth: 120 },
  {
    accessor: "amount",
    align: "end",
    cell: ({ value }) => formatCurrency(Number(value)),
    header: "Amount",
    id: "amount",
    width: 140,
  },
];

const auditColumns: TableColumnDef<AuditRow>[] = [
  { accessor: "occurredAt", cell: ({ value }) => formatDate(value as Date), header: "Time", id: "time", minWidth: 120 },
  { accessor: "actor", header: "Actor", id: "actor", minWidth: 100 },
  { accessor: "action", header: "Action", id: "action" },
  { accessor: "status", header: "Status", id: "status" },
];

type LayoutCountRow = {
  boxes: number;
  cached: number;
  dropped: number;
  full: number;
  incremental: number;
  measured: number;
  skipped: number;
  visited: number;
};

const layoutCountRows: LayoutCountRow[] = [
  { boxes: 100, cached: 41, dropped: 0, full: 100, incremental: 7, measured: 12, skipped: 93, visited: 7 },
  { boxes: 1_000, cached: 322, dropped: 0, full: 1_000, incremental: 11, measured: 19, skipped: 989, visited: 11 },
  { boxes: 10_000, cached: 2_840, dropped: 1, full: 10_000, incremental: 14, measured: 23, skipped: 9_986, visited: 14 },
  { boxes: 100_000, cached: 27_316, dropped: 6, full: 100_000, incremental: 18, measured: 31, skipped: 99_982, visited: 18 },
];

const countFormat = new Intl.NumberFormat("en-US");

function countColumn(id: keyof LayoutCountRow, header: string): TableColumnDef<LayoutCountRow> {
  return {
    accessor: id,
    align: id === "boxes" ? undefined : "end",
    cell: ({ value }) => countFormat.format(Number(value)),
    header,
    id,
  };
}

const layoutCountColumns = [
  countColumn("boxes", "Boxes"),
  countColumn("full", "Full layout"),
  countColumn("cached", "Cached layout"),
  countColumn("incremental", "Incremental layout"),
];

const allLayoutCountColumns = [
  ...layoutCountColumns,
  countColumn("visited", "Nodes visited"),
  countColumn("skipped", "Nodes skipped"),
  countColumn("measured", "Text measured"),
  countColumn("dropped", "Frames dropped"),
];

const phonePipelineColumns = pinColumn(pipelineColumns, "account", 184);
const pinnedCustomerColumns = pinColumn(customerColumns, "account");
const phoneCustomerColumns = pinColumn(customerColumns, "account", 184);

function VariationsPage() {
  const pipelineRows = useMemo(() => createPipelineRows(5_000), []);
  const customerRows = useMemo(() => createCustomerRows(10_000), []);
  const auditRows = useMemo(() => createAuditRows(12), []);
  const narrow = useNarrow();
  const tableColumns = narrow ? phonePipelineColumns : pipelineColumns;
  const wideColumns = narrow ? phoneCustomerColumns : pinnedCustomerColumns;
  const [filter, setFilter] = useState<TableFilter<PipelineRow> | null>(null);
  const [density, setDensity] = useState<TableDensity>("comfortable");

  return (
    <SiteShell
      description={
        <p>
          Four ways to use the package, from a plain table for a short result to a grid for wide
          data. Start with the smallest one that fits.
        </p>
      }
      page="variations"
      title="Table variations"
    >
      <div className="content-grid variations-grid">
        <TablePanel
          title="1. Plain result table"
          description="Table renders an ordinary HTML table as tall as its rows. Use it for results, reports and comparisons."
        >
          <CompositionList
            items={["Table", "compact density"]}
          />
          <Table
            ariaLabel="Pipeline result sample"
            columns={semanticColumns}
            density="compact"
            rowKey="id"
            rows={pipelineRows.slice(0, 8)}
            striped
          />
        </TablePanel>

        <TablePanel
          title="2. Searchable table"
          description="DataTable with a search field and a row-height switch around it. Rows can be selected, columns filtered and resized."
        >
          <CompositionList
            items={["DataTable", "column filters", "row selection", "column resizing", "row numbers"]}
          />
          <Toolbar aria-label="Search and density" className="table-toolbar" justify="between">
            <ToolbarGroup className="table-toolbar__search">
              <SearchControl
                label="Search pipeline variation"
                onChange={(query) =>
                  setFilter((current) => searchTextColumns(current, query, tableColumns))
                }
                placeholder="Account, owner, region…"
                value={filter?.query ?? ""}
              />
            </ToolbarGroup>
            <ToolbarSpacer />
            <ToolbarGroup>
              <ToggleGroup
                aria-label="Row height"
                onValueChange={(value) => {
                  if (value) setDensity(value as TableDensity);
                }}
                role="group"
                type="single"
                value={density}
              >
                <ToggleGroupItem value="comfortable">Comfortable</ToggleGroupItem>
                <ToggleGroupItem value="compact">Compact</ToggleGroupItem>
              </ToggleGroup>
            </ToolbarGroup>
          </Toolbar>
          <HighlightContext value={filter?.query ?? ""}>
            <DataTable
              ariaLabel="Searchable pipeline variation"
              columnMenu
              columnResizing
              columns={tableColumns}
              density={density}
              height={420}
              onStateChange={({ state, type }) => {
                if (type === "filter") setFilter(state.filter);
              }}
              rowKey="id"
              rows={pipelineRows}
              selectionMode="multiple"
              showRowIndex
              state={{ filter }}
            />
          </HighlightContext>
        </TablePanel>

        <TablePanel
          title="3. Wide table"
          description="VirtualTable renders only the rows and columns on screen. The account stays pinned while you scroll sideways."
        >
          <CompositionList
            items={["VirtualTable", "pinned column", "column filters", "column resizing"]}
          />
          <VirtualTable
            ariaLabel="Wide customer variation"
            columnMenu
            columnResizing
            columnVirtualization
            columns={wideColumns}
            height={460}
            rowKey="id"
            rows={customerRows}
            selectionMode="multiple"
          />
        </TablePanel>

        <TablePanel
          title="4. Short report"
          description="Twelve rows need no grid: this is the plain Table again, with formatted dates."
        >
          <CompositionList items={["Table", "empty state"]} />
          <Table
            ariaLabel="Audit report variation"
            columns={auditColumns}
            emptyState="No audit events"
            rowKey="id"
            rows={auditRows}
          />
        </TablePanel>

        <TablePanel
          title="Plain table where space is tight"
          description="The same Table in a column 360 pixels wide, as on a phone. Headers wrap between words before the table scrolls sideways. While columns are hidden, the edge they are behind is shaded."
        >
          <div className="narrow-column">
            <Table
              ariaLabel="Layout counts"
              columns={layoutCountColumns}
              density="compact"
              rowKey="boxes"
              rows={layoutCountRows}
            />
            <Table
              ariaLabel="All layout counts"
              columns={allLayoutCountColumns}
              density="compact"
              rowKey="boxes"
              rows={layoutCountRows}
            />
          </div>
        </TablePanel>
      </div>
    </SiteShell>
  );
}

function CompositionList({ items }: { items: readonly string[] }) {
  return (
    <div className="composition-summary">
      <strong>Uses</strong>
      <span>{items.join(" · ")}</span>
    </div>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <VariationsPage />
  </StrictMode>,
);
