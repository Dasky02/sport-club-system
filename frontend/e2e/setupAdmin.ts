import { expect, type Page } from "@playwright/test";

export async function setupAdmin(page: Page, username: string, token: string, apiUrl: string) {
  await page.goto("/register");
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill("E2e-test-password-2026");
  await page.getByLabel("Heslo znovu").fill("E2e-test-password-2026");
  await page.getByRole("button", { name: "Vytvořit účet" }).click();
  await expect(page.getByRole("heading", { name: "Účet je připravený." })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill("E2e-test-password-2026");
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/profile");
  await page.getByLabel("Jméno", { exact: true }).fill("Testovací");
  await page.getByLabel("Příjmení", { exact: true }).fill("Správce");
  const onboarding = page.waitForResponse(r => r.url().endsWith("/me/person") && r.request().method() === "POST");
  await page.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }).check();
  await page.getByRole("button", { name: "Uložit osobní údaje" }).click();
  expect((await onboarding).status()).toBe(201);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).profileState).toBe("COMPLETE");
  await page.goto("/setup");
  await page.getByLabel("Instalační token", { exact: true }).fill(token);
  const setup = page.waitForResponse(r => r.url().endsWith("/club/setup") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Převzít správu klubu" }).click();
  expect((await setup).status()).toBe(200);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).role).toBe("ADMIN");
}
