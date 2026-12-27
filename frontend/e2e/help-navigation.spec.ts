import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/auth/me", route => route.fulfill({ status: 401 }));
});

test("stará záložka otevře kapitolu a Zpět vrátí návštěvníka na původní stránku", async ({ page }) => {
  await page.goto("/login");
  await page.goto("/help#prihlaseni");

  await expect(page).toHaveURL(/\/help\/prihlaseni$/);
  await expect(page.getByRole("article", { name: "Registrace a přihlášení" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
});

test("po výpadku nápovědy se načte přímo odkazovaná část kapitoly", async ({ page }) => {
  await page.route("**/help/content", route => route.fulfill({ status: 503 }));
  const target = "/help/prihlaseni#krok-prihlaseni-se-nedari";
  await page.goto(target);
  const retry = page.getByRole("button", { name: "Zkusit znovu" });
  await expect(retry).toBeVisible();

  await page.unroute("**/help/content");
  await retry.click();
  await expect(page.getByRole("article").getByRole("heading", { name: "Přihlášení se nedaří" })).toBeInViewport();
  await expect(retry).toHaveCount(0);
  await expect(page).toHaveURL(target);
});
