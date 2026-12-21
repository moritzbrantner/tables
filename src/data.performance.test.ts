import { afterEach, describe, expect, it, vi } from "vitest";

import { applyTableFilter, applyTableSort, createTableModel, type TableDataColumn } from "./data";
import { setTableQueryKernel } from "./query-kernel";

afterEach(() => {
  vi.restoreAllMocks();
  setTableQueryKernel(null);
});

describe("query work ratchets", () => {
  it.each([1_000, 10_000])("does not perform locale setup per ordinary ASCII cell at %i rows", (size) => {
    setTableQueryKernel(null);
    const rows = Array.from({ length: size }, (_, id) => ({ id, name: `Account ${id}` }));
    const columns: TableDataColumn<(typeof rows)[number]>[] = [
      { id: "id", accessor: "id" },
      { id: "name", accessor: "name" },
    ];
    const expected = rows.filter((row) => row.name.toLowerCase().includes("account 17"));
    const lower = vi.spyOn(String.prototype, "toLocaleLowerCase");
    const actual = applyTableFilter(rows, columns, { query: "ACCOUNT 17" });
    const calls = lower.mock.calls.length;
    lower.mockRestore();
    expect(actual).toEqual(expected);
    // Allows query preparation, not one Intl operation per row or cell.
    expect(calls).toBeLessThanOrEqual(2);
  });

  it("materializes kernel indices without a map/filter intermediate array", () => {
    const rows = [{ id: 0 }, undefined, { id: 2 }, { id: 3 }];
    const sourceIndices = [0, 1, 2, 3];
    const map = vi.spyOn(sourceIndices, "map");
    setTableQueryKernel({
      queryTable: () => ({
        filteredRowCount: sourceIndices.length,
        sourceIndices,
      }),
    });

    const model = createTableModel({
      columns: [{ id: "id", accessor: (row) => row?.id, type: "number" }],
      rows,
      sort: [{ columnId: "id", direction: "asc" }],
    });

    expect(model.rows).toEqual([{ id: 0 }, { id: 2 }, { id: 3 }]);
    expect(model.filteredRowCount).toBe(4);
    expect(map).not.toHaveBeenCalled();
  });

  it("reads each custom sort value at most once and later rules only on ties", () => {
    setTableQueryKernel(null);
    const rows = Array.from({ length: 1_000 }, (_, id) => ({ group: id % 2, id }));
    const groupAccessor = vi.fn((row: (typeof rows)[number]) => row.group);
    const idAccessor = vi.fn((row: (typeof rows)[number]) => -row.id);
    const unusedAccessor = vi.fn((row: (typeof rows)[number]) => row.id);
    const columns: TableDataColumn<(typeof rows)[number]>[] = [
      { id: "id", accessor: "id", sortAccessor: unusedAccessor },
      { id: "group", accessor: groupAccessor },
      { id: "reverse", accessor: "id", sortAccessor: idAccessor },
    ];

    const sorted = applyTableSort(rows, columns, [
      { columnId: "group", direction: "asc" },
      { columnId: "reverse", direction: "asc" },
    ]);

    expect(sorted.slice(0, 2).map((row) => row.id)).toEqual([998, 996]);
    expect(sorted.at(-1)?.id).toBe(1);
    expect(groupAccessor).toHaveBeenCalledTimes(rows.length);
    expect(idAccessor).toHaveBeenCalledTimes(rows.length);
    expect(unusedAccessor).not.toHaveBeenCalled();

    const uniqueFirst = vi.fn((row: (typeof rows)[number]) => row.id);
    const secondary = vi.fn((row: (typeof rows)[number]) => row.group);
    applyTableSort(
      rows,
      [
        { id: "unique", accessor: uniqueFirst },
        { id: "secondary", accessor: secondary },
      ],
      [
        { columnId: "unique", direction: "asc" },
        { columnId: "secondary", direction: "asc" },
      ],
    );
    expect(secondary).not.toHaveBeenCalled();
  });

  it("keeps Turkish capital I on the host-locale path", () => {
    setTableQueryKernel(null);
    const nativeLower = String.prototype.toLocaleLowerCase;
    vi.spyOn(String.prototype, "toLocaleLowerCase").mockImplementation(function (
      this: string,
      locales?: Parameters<typeof nativeLower>[0],
    ) {
      return nativeLower.call(this, locales ?? "tr");
    });
    const rows = ["I", "i", "İ", "I\u0307", "A", "J"].map((text) => ({ text }));
    const columns: TableDataColumn<(typeof rows)[number]>[] = [{ id: "text", accessor: "text" }];
    const result = applyTableFilter(rows, columns, { query: "i" });
    expect(result.map((row) => row.text)).toEqual(["i", "İ", "I\u0307"]);
  });

  it("preserves Unicode context and explicit locale semantics", () => {
    setTableQueryKernel(null);
    const rows = ["Account 17", "I", "İ", "Σ", "ΟΣ", "I\u0301", "J\u0301", "A", "ẞ", ""]
      .map((text) => ({ text }));
    const columns: TableDataColumn<(typeof rows)[number]>[] = [{ id: "text", accessor: "text" }];
    for (const locale of [undefined, "tr", "az", "lt", "de", "el", ["tr", "en"]]) {
      for (const query of ["account", "I", "i", "ı", "İ", "σ", "a", "\u0307"]) {
        const needle = query.toLocaleLowerCase(locale);
        const expected = rows.filter((row) => row.text.toLocaleLowerCase(locale).includes(needle));
        expect(applyTableFilter(rows, columns, { query }, locale)).toEqual(expected);
      }
    }
    expect(() => applyTableFilter(rows, columns, { query: "account" }, "not_a_tag")).toThrow();
  });
});

describe("source positions in filtered models", () => {
  it("only calls the predicate for unmatched candidates without mapping the whole snapshot", () => {
    const rows = Array.from({ length: 10_000 }, (_, id) => ({ id }));
    const map = vi.spyOn(rows, "map");
    const predicate = vi.fn((_row: { id: number }, index: number) => index === 7);
    setTableQueryKernel({
      queryTable: () => ({ filteredRowCount: 2, sourceIndices: [1, 4] }),
    });
    const filtered = applyTableFilter(rows, [{ id: "id", accessor: "id" }], {
      query: "match", predicate,
    });
    expect(filtered).toEqual([rows[1], rows[4], rows[7]]);
    expect(map).not.toHaveBeenCalled();
    expect(predicate).toHaveBeenCalledTimes(rows.length - 2);
  });

  it.each(["accessor", "sortAccessor"] as const)("preserves source positions for %s on duplicate rows", (key) => {
    const shared = { label: "keep" };
    const middle = { label: "keep" };
    const rows = [{ label: "hide" }, shared, middle, shared];
    const rank = vi.fn((_row: typeof shared, index: number) => [0, 3, 1, 2][index]);
    const columns: TableDataColumn<typeof shared>[] = [
      { id: "label", accessor: "label" },
      { id: "rank", accessor: "label", [key]: rank },
    ];
    const model = createTableModel({
      columns, rows, filter: { query: "keep", queryColumnIds: ["label"] },
      sort: [{ columnId: "rank", direction: "asc" }],
    });
    expect(rank.mock.calls.map(([, index]) => index).sort()).toEqual([1, 2, 3]);
    expect(model.rows[0]).toBe(middle);
    expect(model.rows[1]).toBe(shared);
    expect(model.rows[2]).toBe(shared);
  });
});
