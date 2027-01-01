import { expect, test, type Locator, type Page } from "@playwright/test";

const phone = { hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } };

function plainTable(page: Page, name: string) {
  const table = page.getByRole("table", { exact: true, name });
  const scroll = table.locator("xpath=..");

  return { host: scroll.locator("xpath=.."), scroll, table };
}

function widths(scroll: Locator) {
  return scroll.evaluate((element) => ({
    container: element.clientWidth,
    table: element.scrollWidth,
  }));
}

/** How strongly each edge is shaded, from 0 (not at all) to 1. */
function shade(host: Locator) {
  return host.evaluate((element) => {
    const opacity = (pseudo: string) => {
      const style = getComputedStyle(element, pseudo);
      return style.content === "none" ? 0 : Math.round(Number(style.opacity) * 100) / 100;
    };

    return { end: opacity("::after"), start: opacity("::before") };
  });
}

test.describe("on a phone", () => {
  test.use(phone);

  test("four short columns fit by wrapping their headers", async ({ page }, testInfo) => {
    await page.goto("/variations.html");
    const { host, scroll, table } = plainTable(page, "Layout counts");
    await table.scrollIntoViewIfNeeded();
    await host.screenshot({ path: testInfo.outputPath("four-columns.png") });

    const measured = await widths(scroll);
    expect(measured.table, JSON.stringify(measured)).toBe(measured.container);
    await expect(table.getByRole("columnheader", { name: "Incremental layout" })).toBeInViewport({
      ratio: 0.99,
    });
    await expect(table.getByRole("cell", { name: "27,316" })).toHaveCSS(
      "white-space",
      "nowrap",
    );
    expect(await shade(host)).toEqual({ end: 0, start: 0 });
  });

  test("shades the edge that hides columns, and only that edge", async ({ page }, testInfo) => {
    await page.goto("/variations.html");
    const { host, scroll, table } = plainTable(page, "All layout counts");
    await table.scrollIntoViewIfNeeded();
    await host.screenshot({ path: testInfo.outputPath("eight-columns.png") });

    const measured = await widths(scroll);
    expect(measured.table).toBeGreaterThan(measured.container);
    await expect.poll(() => shade(host)).toEqual({ end: 1, start: 0 });

    // The shade is drawn over the last visible cells and must leave them to the pointer.
    const hit = await scroll.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const target = document.elementFromPoint(box.right - 6, box.top + box.height / 2);
      return target?.closest("td, th") !== null && element.contains(target);
    });
    expect(hit).toBe(true);

    await scroll.evaluate((element) => element.scrollTo({ left: 80 }));
    await expect.poll(() => shade(host)).toEqual({ end: 1, start: 1 });

    await scroll.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
    await expect.poll(() => shade(host)).toEqual({ end: 0, start: 1 });
    await expect(table.getByRole("columnheader", { name: "Frames dropped" })).toBeInViewport({
      ratio: 0.99,
    });
  });
});

test.describe("on a wide screen", () => {
  test.use({ viewport: { height: 800, width: 1280 } });

  test("wraps headers by the width of the table's own column, not of the screen", async ({ page }) => {
    await page.goto("/variations.html");

    const narrow = plainTable(page, "Layout counts");
    const measured = await widths(narrow.scroll);
    expect(measured.table, JSON.stringify(measured)).toBe(measured.container);
    expect(measured.container).toBeLessThanOrEqual(360);

    const wide = plainTable(page, "Audit report variation");
    await expect(wide.table.getByRole("columnheader", { name: "Status" })).toHaveCSS(
      "white-space",
      "nowrap",
    );
    const wideWidths = await widths(wide.scroll);
    expect(wideWidths.table).toBe(wideWidths.container);
    expect(await shade(wide.host)).toEqual({ end: 0, start: 0 });
  });
});
