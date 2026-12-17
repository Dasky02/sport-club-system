import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("změna a přidání kapitoly v běžící instalaci obnoví obsah i rozcestník", async ({ page }) => {
  const directory = process.env.E2E_HELP_DIR;
  test.skip(!directory, "Pouze pro dočasnou kopii připojenou k testovací instalaci.");
  const prefix = "test-" + randomUUID();
  const first = join(directory!, prefix + ".md");
  const second = join(directory!, prefix + "-new.md");
  const chapter = (title: string, text: string) => `---\norder: 20\naudience: guest\n---\n\n# ${title}\n\n${text}\n`;
  await writeFile(first, chapter("Původní postup", "Starý text"), { flag: "wx" });
  try {
    await page.goto("/help");
    const nav = page.getByRole("navigation", { name: "Obsah nápovědy" });
    await nav.getByRole("link", { name: "Původní postup" }).click();
    await expect(page.getByText("Starý text")).toBeVisible();
    await writeFile(first, chapter("Upravený postup", "Opravený text"));
    await writeFile(second, chapter("Nová kapitola", "Další krok"), { flag: "wx" });
    try {
      await page.reload();
      await expect(nav.getByText("Upravený postup")).toBeVisible();
      await expect(nav.getByText("Nová kapitola")).toBeVisible();
      await expect(page.getByText("Opravený text")).toBeVisible();
      await expect(page.getByText("Starý text")).toHaveCount(0);
      await nav.getByRole("link", { name: "Nová kapitola" }).click();
      await expect(page.getByText("Další krok")).toBeVisible();
    } finally { await unlink(second); }
  } finally { await unlink(first); }
});
