import { cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VirtualTable, type TableColumn, type VirtualTableProps } from "./react";

type Row = { amount: number; id: number };

const rows: Row[] = Array.from({ length: 1_000 }, (_, id) => ({ amount: 1_000 - id, id }));
const columns: TableColumn<Row>[] = [
  { accessor: "id", header: "ID", id: "id", type: "number", width: 200 },
  {
    accessor: "amount",
    cell: ({ value }) => `$${Number(value)}`,
    header: "Amount",
    id: "amount",
    type: "number",
    width: 200,
  },
];

function renderGrid(props: Partial<VirtualTableProps<Row>> = {}) {
  render(
    <VirtualTable
      ariaLabel="Orders"
      columns={columns}
      height={400}
      overscan={0}
      rowHeight={40}
      rowKey="id"
      rows={rows}
      {...props}
    />,
  );
  return screen.getByRole("grid", { name: "Orders" });
}

function scrollDown(grid: HTMLElement, top: number) {
  grid.scrollTop = top;
  fireEvent.scroll(grid);
}

function tap(element: HTMLElement) {
  const event = createEvent.click(element);
  Object.defineProperty(event, "pointerType", { value: "touch" });
  fireEvent(element, event);
}

describe("VirtualTable defaults", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps each row's stripe while the rendered window moves", () => {
    const grid = renderGrid();
    const stripe = () =>
      screen
        .getByRole("gridcell", { name: "5" })
        .closest('[role="row"]')
        ?.classList.contains("mb-table__row--alt");

    expect(stripe()).toBe(true);
    scrollDown(grid, 40);
    expect(stripe()).toBe(true);
    scrollDown(grid, 80);
    expect(stripe()).toBe(true);
  });

  it("starts at the first row after sorting", async () => {
    const grid = renderGrid();
    scrollDown(grid, 20_000);
    expect(screen.queryByRole("gridcell", { name: "$1" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Sort Amount ascending" }));

    expect(grid.scrollTop).toBe(0);
    expect(screen.getByRole("gridcell", { name: "$1" })).toBeTruthy();
  });

  it("keeps the scroll position of a manual table, whose rows the host replaces", async () => {
    const grid = renderGrid({ mode: "manual" });
    scrollDown(grid, 20_000);

    await userEvent.click(screen.getByRole("button", { name: "Sort Amount ascending" }));

    expect(grid.scrollTop).toBe(20_000);
  });

  it("adds and removes rows by tapping in multiple selection mode", () => {
    const grid = renderGrid({ selectionMode: "multiple" });
    const selected = () =>
      within(grid)
        .getAllByRole("row", { selected: true })
        .map((row) => row.getAttribute("aria-rowindex"));

    tap(screen.getByRole("gridcell", { name: "1" }));
    tap(screen.getByRole("gridcell", { name: "3" }));
    expect(selected()).toEqual(["3", "5"]);

    tap(screen.getByRole("gridcell", { name: "1" }));
    expect(selected()).toEqual(["5"]);
  });

  it("applies a filter value with Enter and keeps the menu open while it scrolls", async () => {
    const grid = renderGrid({ columnMenu: true });
    await userEvent.click(screen.getByRole("button", { name: "Open column actions for ID" }));
    const menu = screen.getByRole("dialog", { name: "Column actions for ID" });

    // The menu ignores every scroll event in its first 100 ms.
    vi.spyOn(performance, "now").mockReturnValue(performance.now() + 1_000);
    fireEvent.scroll(menu);
    expect(screen.getByRole("dialog", { name: "Column actions for ID" })).toBe(menu);

    await userEvent.type(within(menu).getByRole("spinbutton"), "7{Enter}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(grid).getAllByRole("row")).toHaveLength(2);
  });

  it("marks the table while columns are hidden past the right edge", () => {
    const grid = renderGrid();
    const host = grid.parentElement!;
    expect(host.hasAttribute("data-overflow-end")).toBe(true);

    grid.scrollLeft = 100;
    fireEvent.scroll(grid);
    expect(host.hasAttribute("data-overflow-end")).toBe(false);
  });

  it("offers the shown text of a cell as its tooltip", () => {
    renderGrid();
    expect(screen.getByRole("gridcell", { name: "$1000" }).title).toBe("$1000");
  });
});
