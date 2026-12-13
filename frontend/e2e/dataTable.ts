import type { Page } from "@playwright/test";

export function dataRow(page: Page, name: string | RegExp) {
  return page.getByRole("row").and(page.locator(":not(.grid-draft):not(.MuiDataGrid-row--editing)"))
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
}

export function draftRow(page: Page) {
  return page.getByRole("row", { name: "Nový záznam", exact: true });
}
