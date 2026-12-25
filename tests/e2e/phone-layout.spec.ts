import { expect, test } from "@playwright/test";

const pages = [
  "",
  "variations.html",
  "dense.html",
  "wide.html",
  "states.html",
  "windowed.html",
  "server.html",
  "localization.html",
  "benchmarks.html",
];

test.use({ hasTouch: true, isMobile: true, viewport: { height: 844, width: 390 } });

for (const path of pages) {
  test(`/${path} never scrolls sideways on a phone`, async ({ page }) => {
    await page.goto(`/${path}`);
    await expect(page.getByRole("navigation", { name: "Examples navigation" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
}

test("filters from a sheet, shows the filter and resets it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open column actions for Account" }).tap();

  const sheet = page.getByRole("dialog", { name: "Column actions for Account" });
  await expect(sheet).toHaveCSS("left", "0px");
  await expect(sheet).toHaveCSS("bottom", "0px");
  await sheet.getByRole("textbox", { name: "Value" }).fill("Orbit");
  await sheet.getByRole("button", { name: "Apply" }).tap();

  await expect(page.getByTestId("row-count")).toHaveText("4,166 of 50,000 rows match");
  await page.getByRole("button", { name: "Remove Account contains Orbit" }).tap();
  await expect(page.getByTestId("row-count")).toHaveText("50,000 rows");
});

test("selects every matching row and says when filters hide some", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Select all 50,000" }).tap();
  await expect(page.getByText("50,000 rows selected", { exact: true })).toBeVisible();

  await page.getByLabel("Search pipeline").fill("Orbit");
  await expect(page.getByText("45,834 not shown by the current filters")).toBeVisible();
  await page.getByRole("button", { name: "Clear selection" }).tap();
  await expect(page.getByText("No rows selected.", { exact: true })).toBeVisible();
});
