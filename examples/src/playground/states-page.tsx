import { useEffect, useMemo, useState, type ReactNode } from "react";

import {
  VirtualTable,
  createDefaultTableState,
  type TableState,
} from "@moritzbrantner/tables";

import { Button, DescriptionList } from "../demo-ui";
import { auditColumns } from "./columns";
import { createAuditRows, formatDate } from "./data";
import type { AuditRow } from "./model";
import { Detail } from "./selection";
import { TablePanel } from "./table-panel";
import { TableStatus, resetQuery } from "./table-status";

const auditRows = createAuditRows(36);
const firstPage = auditRows.slice(0, 5);

export function StatesPage() {
  return (
    <div className="content-grid states-grid">
      <TablePanel
        title="Loading"
        description="The headings and the previous rows stay in place under a message, so the page does not jump."
      >
        <VirtualTable
          ariaLabel="Loading audit table"
          columns={auditColumns}
          height={260}
          loading
          loadingState="Loading audit events…"
          rowKey="id"
          rows={auditRows.slice(0, 8)}
        />
      </TablePanel>

      <EmptyExample />
      <NoMatchesExample />
      <ErrorExample />
      <PartialExample />
      <RowDetailsExample />
    </div>
  );
}

function EmptyExample() {
  const [rows, setRows] = useState<AuditRow[]>([]);

  return (
    <TablePanel
      title="Empty"
      description="There is no data yet. The message says so and offers the next step."
    >
      <VirtualTable
        ariaLabel="Empty audit table"
        columns={auditColumns}
        emptyState={
          <StateMessage
            action={<Button onClick={() => setRows(auditRows)}>Import sample events</Button>}
            text="No audit events yet."
          />
        }
        height={260}
        rowKey="id"
        rows={rows}
      />
      {rows.length > 0 ? (
        <div>
          <Button onClick={() => setRows([])}>Show the empty table again</Button>
        </div>
      ) : null}
    </TablePanel>
  );
}

function NoMatchesExample() {
  const initialState = useMemo(
    () =>
      createDefaultTableState<AuditRow>({
        filter: {
          columnFilters: [{ columnId: "status", operator: "in", value: ["Failed"] }],
          query: "Acme",
        },
      }),
    [],
  );
  const [state, setState] = useState<TableState<AuditRow>>(initialState);
  const [matching, setMatching] = useState(0);

  return (
    <TablePanel
      title="No matches"
      description="Rows exist, but the filters exclude all of them. Remove one filter or reset them all."
    >
      <TableStatus
        columns={auditColumns}
        matching={matching}
        onChange={setState}
        state={state}
        total={auditRows.length}
      />
      <VirtualTable
        ariaLabel="Filtered audit table"
        columnMenu
        columns={auditColumns}
        emptyState={
          <StateMessage
            action={<Button onClick={() => setState(resetQuery(state))}>Reset filters</Button>}
            text={`None of the ${auditRows.length} events match these filters.`}
          />
        }
        height={260}
        onModelChange={(model) => setMatching(model.rows.length)}
        onStateChange={({ state: nextState }) => setState(nextState)}
        rowKey="id"
        rows={auditRows}
        state={state}
      />
    </TablePanel>
  );
}

function ErrorExample() {
  const [status, setStatus] = useState<"failed" | "loaded" | "loading">("failed");

  useEffect(() => {
    if (status !== "loading") return;
    const timer = window.setTimeout(() => setStatus("loaded"), 900);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <TablePanel
      title="Error"
      description="Loading failed. The message says what went wrong and lets the reader try again. Here the second attempt works."
    >
      <VirtualTable
        ariaLabel="Audit table with a loading error"
        columns={auditColumns}
        emptyState={
          <StateMessage
            action={<Button onClick={() => setStatus("loading")}>Try again</Button>}
            text="The audit events could not be loaded: the server did not answer."
          />
        }
        height={260}
        loading={status === "loading"}
        loadingState="Loading audit events…"
        rowKey="id"
        rows={status === "loaded" ? auditRows : []}
      />
      {status === "loaded" ? (
        <div>
          <Button onClick={() => setStatus("failed")}>Show the error again</Button>
        </div>
      ) : null}
    </TablePanel>
  );
}

function PartialExample() {
  const [complete, setComplete] = useState(false);

  return (
    <TablePanel
      title="Partial data"
      description="Only some rows have arrived. The count makes clear that the list goes on."
    >
      <VirtualTable
        ariaLabel="Partly loaded audit table"
        columns={auditColumns}
        height={260}
        mode="manual"
        rowKey="id"
        rows={complete ? auditRows : firstPage}
        totalRowCount={auditRows.length}
      />
      <div className="benchmark-actions">
        <span aria-live="polite">
          {complete ? auditRows.length : firstPage.length} of {auditRows.length} events loaded
        </span>
        <Button onClick={() => setComplete((current) => !current)}>
          {complete ? "Back to the first 5" : "Load the rest"}
        </Button>
      </div>
    </TablePanel>
  );
}

function RowDetailsExample() {
  const [selectedRow, setSelectedRow] = useState<AuditRow>(auditRows[0]);

  return (
    <TablePanel
      title="Row details"
      description="Click a row, or move to it with the arrow keys and press Enter, to see its record below."
    >
      <VirtualTable
        ariaLabel="Interactive audit table"
        columns={auditColumns}
        height={300}
        initialState={{ selection: { selectedRowKeys: [auditRows[0].id] } }}
        onRowClick={setSelectedRow}
        rowKey="id"
        rows={auditRows}
        selectionMode="single"
      />
      <DescriptionList className="detail-list">
        <Detail label="Resource" value={selectedRow.resource} />
        <Detail label="Actor" value={selectedRow.actor} />
        <Detail label="Action" value={selectedRow.action} />
        <Detail label="Status" value={selectedRow.status} />
        <Detail label="Occurred" value={formatDate(selectedRow.occurredAt)} />
      </DescriptionList>
    </TablePanel>
  );
}

function StateMessage({ action, text }: { action: ReactNode; text: string }) {
  return (
    <div className="state-message">
      <p>{text}</p>
      {action}
    </div>
  );
}
