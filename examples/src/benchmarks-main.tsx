import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  Table,
  createTableModel,
  type TableColumnDef,
  type TableDataColumn,
} from "@moritzbrantner/tables";
import { loadTableWasmKernel } from "@moritzbrantner/tables/wasm";
import "../../table.css";
import { Alert, AlertDescription, Button } from "./demo-ui";
import { SiteShell } from "./playground/site-shell";
import { TablePanel } from "./playground/table-panel";
import "./styles.css";

type BenchmarkResult = {
  medianMs: number;
  samplesMs: number[];
  size: number;
  workload: string;
};

type BenchmarkReport = {
  environment: {
    arch: string;
    bun: string | null;
    cpuCount: number;
    cpuModel: string | null;
    platform: string;
  };
  methodology: {
    sampleCount: number;
    sizes: number[];
    timing: string;
  };
  results: BenchmarkResult[];
  version: number;
};

type BrowserComparisonResult = {
  referenceMedianMs: number;
  ratio: number;
  size: number;
  tablesMedianMs: number;
};

type BenchmarkRow = {
  id: number;
  name: string;
  region: string;
  stage: string;
  value: number;
};

type ComparisonTarget = {
  approach: string;
  benchmarkStatus: string;
  library: string;
  url: string;
  virtualization: string;
};

/** Names from scripts/benchmark-table-query.ts. */
const workloadLabels: Record<string, string> = {
  "controlled-state-update": "Store a new sort and filter",
  "global-filter": "Search all columns",
  "model-query": "Search, filter and sort together",
  "multi-column-sort": "Sort by three columns",
  "quick-comparison-model": "Quick comparison, this package",
  "quick-comparison-reference": "Quick comparison, plain JavaScript",
  "structured-filter": "Filter two columns",
};

const benchmarkColumns: TableColumnDef<BenchmarkResult>[] = [
  {
    accessor: "workload",
    cell: ({ value }) => workloadLabels[String(value)] ?? String(value),
    header: "What was run",
    id: "workload",
    minWidth: 150,
  },
  {
    accessor: "size",
    align: "end",
    cell: ({ value }) => Number(value).toLocaleString("en-US"),
    header: "Rows",
    id: "size",
    width: 80,
  },
  {
    accessor: "medianMs",
    align: "end",
    cell: ({ value }) => formatDuration(Number(value)),
    header: "Median",
    id: "median",
    width: 90,
  },
  {
    accessor: "samplesMs",
    align: "end",
    cell: ({ value }) => (value as number[]).map((sample) => sample.toFixed(2)).join(", "),
    header: "Each run (ms)",
    id: "samples",
    minWidth: 260,
  },
];

const browserComparisonColumns: TableColumnDef<BrowserComparisonResult>[] = [
  {
    accessor: "size",
    align: "end",
    cell: ({ value }) => Number(value).toLocaleString(),
    header: "Rows",
    id: "size",
  },
  {
    accessor: "tablesMedianMs",
    align: "end",
    cell: ({ value }) => formatDuration(Number(value)),
    header: "This package",
    id: "tables",
  },
  {
    accessor: "referenceMedianMs",
    align: "end",
    cell: ({ value }) => formatDuration(Number(value)),
    header: "Plain JavaScript",
    id: "reference",
  },
  {
    accessor: "ratio",
    align: "end",
    cell: ({ value }) => (Number(value) > 0 ? `${Number(value).toFixed(2)}×` : "–"),
    header: "Ratio",
    id: "ratio",
  },
];

const comparisonTargetColumns: TableColumnDef<ComparisonTarget>[] = [
  {
    accessor: "library",
    cell: ({ row, value }) => (
      <a href={row.url} rel="noreferrer" target="_blank">
        {String(value)}
      </a>
    ),
    header: "Library",
    id: "library",
    minWidth: 180,
  },
  { accessor: "approach", header: "Approach", id: "approach", minWidth: 260 },
  {
    accessor: "virtualization",
    header: "Renders only what is on screen",
    id: "virtualization",
    minWidth: 250,
  },
  {
    accessor: "benchmarkStatus",
    header: "Measured",
    id: "benchmark-status",
    minWidth: 220,
  },
];

const comparisonTargets: ComparisonTarget[] = [
  {
    approach: "React components, and the same search and sorting without a component",
    benchmarkStatus: "Measured on this page",
    library: "@moritzbrantner/tables",
    url: "https://github.com/moritzbrantner/tables",
    virtualization: "Rows, and columns if you turn it on",
  },
  {
    approach: "Table state and row logic without components; you write the markup",
    benchmarkStatus: "Search and sorting only, version 8.21.3; not shown here",
    library: "TanStack Table",
    url: "https://tanstack.com/table/latest/docs/overview",
    virtualization: "With a second library such as TanStack Virtual",
  },
  {
    approach: "Ready-made React data grid",
    benchmarkStatus: "Browser comparison, version 36.2.0",
    library: "AG Grid Community",
    url: "https://www.ag-grid.com/react-data-grid/getting-started/",
    virtualization: "Rows and columns",
  },
  {
    approach: "Ready-made data grid in the Material UI style",
    benchmarkStatus: "Browser comparison, version 9.14.0",
    library: "MUI X Data Grid Community",
    url: "https://mui.com/x/react-data-grid/",
    virtualization: "Rows and columns",
  },
];

const queryColumns: TableDataColumn<BenchmarkRow>[] = [
  { accessor: "id", id: "id", type: "number" },
  { accessor: "name", id: "name", type: "string" },
  { accessor: "region", id: "region", type: "string" },
  { accessor: "stage", id: "stage", type: "string" },
  { accessor: "value", id: "value", type: "number" },
];

function BenchmarksPage() {
  const [report, setReport] = useState<BenchmarkReport | null>(null);
  const [reportError, setReportError] = useState(false);
  const [browserResults, setBrowserResults] = useState<BrowserComparisonResult[]>([]);
  const [browserError, setBrowserError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("./benchmarks/query.json")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<BenchmarkReport>;
      })
      .then((nextReport) => {
        if (!cancelled) setReport(nextReport);
      })
      .catch(() => {
        if (!cancelled) setReportError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const environment = useMemo(() => {
    if (!report) return null;
    const parts = [
      report.environment.platform,
      report.environment.arch,
      report.environment.cpuModel,
      report.environment.bun ? `Bun ${report.environment.bun}` : null,
    ].filter(Boolean);
    return parts.join(" · ");
  }, [report]);

  const runBrowserComparison = async () => {
    setRunning(true);
    setBrowserError(null);
    try {
      const kernel = await loadTableWasmKernel();
      if (!kernel) {
        throw new Error("The tables Rust/Wasm query kernel could not be loaded in this browser.");
      }
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      setBrowserResults(runQuickComparison());
    } catch (error) {
      setBrowserError(error instanceof Error ? error.message : String(error));
    } finally {
      setRunning(false);
    }
  };

  return (
    <SiteShell
      description={
        <p>
          How long searching, filtering and sorting take, measured on every deployment of this site
          and, if you like, in your own browser.
        </p>
      }
      page="benchmarks"
      title="Benchmarks"
    >
      <div className="content-grid benchmark-grid">
        <TablePanel
          title="Measured for this version of the site"
          description="Generated accounts with five columns, on the server that builds this site. Each task ran once to warm up, then five times. Lower is better. Drawing the table is not included, and this machine uses the TypeScript version of the search and sorting; a browser uses the WebAssembly version."
        >
          {report ? (
            <>
              <p className="benchmark-conclusion">{summarizeReport(report)}</p>
              <Table
                ariaLabel="Latest CI query benchmark results"
                columns={benchmarkColumns}
                density="compact"
                rowKey={(row) => `${row.workload}-${row.size}`}
                rows={report.results}
              />
              <p className="benchmark-footnote">
                Machine: {environment}.
              </p>
            </>
          ) : reportError ? (
            <Alert>
              <AlertDescription>
                The measurements could not be loaded. A local build does not include them; the published site does.
              </AlertDescription>
            </Alert>
          ) : (
            <p className="benchmark-footnote">Loading the measurements…</p>
          )}
        </TablePanel>

        <TablePanel
          title="Compare with plain JavaScript on your device"
          description="Runs one search, one filter and a sort by two columns in this browser: once with this package, once with a hand-written filter and sort. Takes a few seconds; the page may pause."
        >
          <div className="benchmark-actions">
            <Button disabled={running} onClick={runBrowserComparison}>
              {running ? "Running…" : "Run in this browser"}
            </Button>
            <span>1,000, 10,000 and 50,000 rows, five runs each</span>
          </div>
          {browserError ? (
            <Alert>
              <AlertDescription>{browserError}</AlertDescription>
            </Alert>
          ) : null}
          {browserResults.length > 0 ? (
            <>
              <p aria-live="polite" className="benchmark-conclusion">
                {summarizeComparison(browserResults)}
              </p>
              <Table
                ariaLabel="Same-browser query comparison"
                columns={browserComparisonColumns}
                density="compact"
                rowKey="size"
                rows={browserResults}
              />
              <p className="benchmark-footnote">
                Ratio: time of this package divided by time of plain JavaScript, so below 1.00× this package was faster. Handing the rows to the query engine happens once, before the clock starts.
              </p>
            </>
          ) : null}
        </TablePanel>

        <TablePanel
          title="Other table libraries"
          description="What each one gives you, and whether this project has measured it with the same data and the same tasks."
        >
          <Table
            ariaLabel="Comparable React table implementations"
            columns={comparisonTargetColumns}
            density="compact"
            rowKey="library"
            rows={comparisonTargets}
          />
          <p className="benchmark-footnote">
            <a href="./references/">Run the browser comparison with AG Grid and MUI X</a>. It draws the
            real grids on your device.
          </p>
        </TablePanel>
      </div>
    </SiteShell>
  );
}

function formatDuration(milliseconds: number): string {
  return milliseconds < 0.01 ? "< 0.01 ms" : `${milliseconds.toFixed(2)} ms`;
}

function summarizeReport(report: BenchmarkReport): string {
  const size = Math.max(...report.methodology.sizes);
  const median = (workload: string) =>
    report.results.find((result) => result.workload === workload && result.size === size)?.medianMs;
  const parts = [
    ["searching", median("global-filter")],
    ["filtering two columns", median("structured-filter")],
    ["sorting by three columns", median("multi-column-sort")],
  ].flatMap(([label, value]) =>
    typeof value === "number" ? [`${label} took ${value.toFixed(value < 10 ? 1 : 0)} ms`] : [],
  );

  return `With ${size.toLocaleString("en-US")} rows, ${parts.join(", ")}.`;
}

function summarizeComparison(results: readonly BrowserComparisonResult[]): string {
  const largest = results[results.length - 1];
  const rows = `With ${largest.size.toLocaleString("en-US")} rows`;
  if (largest.ratio <= 0 || Math.abs(largest.ratio - 1) < 0.1) {
    return `${rows}, both took about the same time here.`;
  }

  return largest.ratio > 1
    ? `${rows}, plain JavaScript was ${largest.ratio.toFixed(1)} times as fast as this package here.`
    : `${rows}, this package was ${(1 / largest.ratio).toFixed(1)} times as fast as plain JavaScript here.`;
}

function runQuickComparison(): BrowserComparisonResult[] {
  return [1_000, 10_000, 50_000].map((size) => {
    const rows = createRows(size);
    const tablesOperation = () =>
      createTableModel({
        columns: queryColumns,
        filter: {
          columnFilters: [
            { caseSensitive: true, columnId: "stage", operator: "equals", value: "Proposal" },
          ],
          query: "account",
          queryColumnIds: ["name"],
        },
        rows,
        sort: [
          { columnId: "region", direction: "asc" },
          { columnId: "value", direction: "desc" },
        ],
      }).rows;
    const referenceOperation = () => referenceQuery(rows);

    const tableParity = tablesOperation();
    const referenceParity = referenceOperation();
    const hasParity =
      tableParity.length === referenceParity.length &&
      tableParity.every((row, index) => row.id === referenceParity[index]?.id);
    if (!hasParity) {
      throw new Error(`Benchmark parity failed at ${size.toLocaleString()} rows.`);
    }

    const tablesMedianMs = measureMedian(tablesOperation);
    const referenceMedianMs = measureMedian(referenceOperation);
    return {
      referenceMedianMs,
      ratio: referenceMedianMs === 0 ? 0 : round(tablesMedianMs / referenceMedianMs),
      size,
      tablesMedianMs,
    };
  });
}

function referenceQuery(rows: readonly BenchmarkRow[]) {
  const filteredRows = rows.filter(
    (row) => row.stage === "Proposal" && row.name.toLowerCase().includes("account"),
  );
  return [...filteredRows].sort((left, right) => {
    const region = left.region.localeCompare(right.region);
    return region || right.value - left.value;
  });
}

function measureMedian(operation: () => unknown) {
  operation();
  const samples = Array.from({ length: 5 }, () => {
    const start = performance.now();
    operation();
    return performance.now() - start;
  }).sort((left, right) => left - right);
  return round(samples[Math.floor(samples.length / 2)] ?? 0);
}

function createRows(size: number): BenchmarkRow[] {
  const regions = ["Europe", "North America", "Asia Pacific", "Latin America"];
  const stages = ["Discovery", "Proposal", "Review", "Closed"];
  return Array.from({ length: size }, (_, index) => ({
    id: index + 1,
    name: `Account ${index % 2_000}`,
    region: regions[index % regions.length] ?? "Europe",
    stage: stages[(index * 7) % stages.length] ?? "Discovery",
    value: (index * 7_919) % 100_000,
  }));
}

function round(value: number) {
  return Math.round(value * 1_000) / 1_000;
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <BenchmarksPage />
  </StrictMode>,
);
