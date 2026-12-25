import { useState } from "react";

import type { TableRowKey } from "@moritzbrantner/tables";

import {
  Button,
  DescriptionList,
  DescriptionListDetail,
  DescriptionListItem,
  DescriptionListTerm,
} from "../demo-ui";
import { formatCount, formatCurrency, formatDate, formatPercent } from "./data";
import type { PipelineRow } from "./model";

/** Selection count and the actions that apply to all selected rows. */
export function SelectionBar({
  matchingRows,
  onSelect,
  selectedRows,
}: {
  matchingRows: readonly PipelineRow[];
  onSelect: (keys: readonly TableRowKey[]) => void;
  selectedRows: readonly PipelineRow[];
}) {
  const [copyResult, setCopyResult] = useState<{ rows: readonly PipelineRow[]; text: string } | null>(
    null,
  );
  const count = selectedRows.length;
  const matchingIds = new Set(count > 0 ? matchingRows.map((row) => row.id) : []);
  const hiddenCount = selectedRows.filter((row) => !matchingIds.has(row.id)).length;
  const allMatchingSelected = matchingRows.length > 0 && count - hiddenCount === matchingRows.length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toCsv(selectedRows));
      setCopyResult({ rows: selectedRows, text: "Copied." });
    } catch {
      setCopyResult({ rows: selectedRows, text: "The browser did not allow copying." });
    }
  };

  return (
    <div aria-label="Selection" className="selection-bar" role="group">
      <p aria-live="polite" className="selection-count">
        {count === 0
          ? "No rows selected."
          : `${formatCount(count)} ${count === 1 ? "row" : "rows"} selected`}
      </p>
      {hiddenCount > 0 ? (
        <p className="selection-hidden">
          {formatCount(hiddenCount)} not shown by the current filters
        </p>
      ) : null}
      <div className="selection-bar__actions">
        <Button
          disabled={matchingRows.length === 0 || allMatchingSelected}
          onClick={() => onSelect(matchingRows.map((row) => row.id))}
        >
          Select all {formatCount(matchingRows.length)}
        </Button>
        <Button disabled={count === 0} onClick={() => onSelect([])}>
          Clear selection
        </Button>
        <Button disabled={count === 0} onClick={() => void copy()}>
          Copy as CSV
        </Button>
        <span aria-live="polite" className="selection-hidden">
          {copyResult?.rows === selectedRows ? copyResult.text : ""}
        </span>
      </div>
    </div>
  );
}

function toCsv(rows: readonly PipelineRow[]): string {
  const lines = rows.map((row) =>
    [
      row.id,
      row.account,
      row.owner,
      row.region,
      row.segment,
      row.stage,
      row.amount,
      Math.round(row.probability * 100),
      row.health,
      row.updatedAt.toISOString().slice(0, 10),
      row.renewalDate.toISOString().slice(0, 10),
    ].join(","),
  );
  return [
    "ID,Account,Owner,Region,Segment,Stage,Amount (USD),Probability (%),Health,Updated,Renewal",
    ...lines,
  ].join("\n");
}

export function PipelineDetails({ rows }: { rows: readonly PipelineRow[] }) {
  if (rows.length === 0) {
    return <p className="selection-hidden">The selected rows and their total appear here.</p>;
  }

  if (rows.length === 1) {
    const row = rows[0];
    return (
      <DescriptionList className="detail-list">
        <Detail label="Account" value={row.account} />
        <Detail label="Owner" value={row.owner} />
        <Detail label="Stage" value={row.stage} />
        <Detail label="Amount" value={formatCurrency(row.amount)} />
        <Detail label="Probability" value={formatPercent(row.probability)} />
        <Detail label="Renewal" value={formatDate(row.renewalDate)} />
      </DescriptionList>
    );
  }

  const totalAmount = rows.reduce((sum, row) => sum + row.amount, 0);
  const averageProbability = rows.reduce((sum, row) => sum + row.probability, 0) / rows.length;
  const listedRows = rows.slice(0, 20);

  return (
    <div className="selection-details">
      <DescriptionList className="detail-list selection-summary">
        <Detail label="Total amount" value={formatCurrency(totalAmount)} />
        <Detail label="Average probability" value={formatPercent(averageProbability)} />
      </DescriptionList>
      <ul aria-label="Selected pipeline rows" className="selected-row-list">
        {listedRows.map((row) => (
          <li className="selected-row-item" key={row.id}>
            <strong>{row.account}</strong>
            <span>
              {row.owner} · {row.stage}
            </span>
            <span>
              {formatCurrency(row.amount)} · {formatPercent(row.probability)}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > listedRows.length ? (
        <p className="selection-hidden">
          Showing the first {formatCount(listedRows.length)} selected rows.
        </p>
      ) : null}
    </div>
  );
}

export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <DescriptionListItem>
      <DescriptionListTerm>{label}</DescriptionListTerm>
      <DescriptionListDetail>{value}</DescriptionListDetail>
    </DescriptionListItem>
  );
}
