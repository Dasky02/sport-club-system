import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dataRow, creationPanel } from "./dataTable";

const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

// Explicit opt-in: this scenario claims an isolated, previously unconfigured club.
// Run each browser project against its own fresh verification database.
test("osoba, jednorázový ADMIN setup a dva sporty přes skutečné API", async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const setupToken = process.env.E2E_SETUP_TOKEN;
  test.skip(!setupToken, "Vyžaduje E2E_SETUP_TOKEN a novou izolovanou testovací databázi.");
  test.skip(testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Jednorázový setup ověřuje jeden projekt nad jednou čistou databází.");

  const suffix = randomUUID().slice(0, 8);
  const username = "club-e2e-" + suffix;
  const password = "E2e-test-password-2026";
  await page.goto("/register");
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill(password);
  await page.getByLabel("Heslo znovu").fill(password);
  await page.getByRole("button", { name: "Vytvořit účet" }).click();
  await expect(page.getByRole("heading", { name: "Účet je připravený." })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const csrfHeaders = async () => {
    const response = await page.request.get(apiUrl + "/auth/csrf");
    expect(response.status()).toBe(200);
    const csrf = await response.json() as { headerName: string; token: string };
    return { [csrf.headerName]: csrf.token };
  };
  const pendingClaim = await page.request.post(apiUrl + "/club/setup", {
    headers: await csrfHeaders(), data: { token: setupToken },
  });
  expect(pendingClaim.status()).toBe(403);
  expect(await pendingClaim.json()).toMatchObject({ code: "PROFILE_INCOMPLETE" });

  await page.goto("/profile");
  await page.getByLabel("Jméno", { exact: true }).fill("Testovací");
  await page.getByLabel("Příjmení", { exact: true }).fill("Správce");
  const onboardingDone = page.waitForResponse(response => response.url().endsWith("/me/person") && response.request().method() === "POST");
  await page.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }).check();
  await page.getByRole("button", { name: "Uložit osobní údaje" }).click();
  expect((await onboardingDone).status()).toBe(201);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).profileState)
    .toBe("COMPLETE");
  expect((await page.request.get(apiUrl + "/sports")).status()).toBe(403);

  await page.goto("/setup");
  await page.getByLabel("Instalační token", { exact: true }).fill("incorrect-test-token");
  await page.getByRole("button", { name: "Převzít správu klubu" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await (await page.request.get(apiUrl + "/auth/me")).json()).toMatchObject({ role: "USER" });
  await page.getByLabel("Instalační token", { exact: true }).fill(setupToken!);
  const setupDone = page.waitForResponse(response => response.url().endsWith("/club/setup") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Převzít správu klubu" }).click();
  expect((await setupDone).status()).toBe(200);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).role)
    .toBe("ADMIN");
  // Drop the token from the live page before any screenshot can be retained.
  await page.goto("/admin/sports");

  for (const [code, name] of [
    ["FOOTBALL_" + suffix.toUpperCase(), "Fotbal " + suffix],
    ["BASKETBALL_" + suffix.toUpperCase(), "Basketbal " + suffix],
  ]) {
    await page.getByRole("button", { name: "Přidat sport", exact: true }).click();
    await page.getByLabel("Kód sportu", { exact: true }).fill(code);
    await creationPanel(page).getByLabel("Název sportu", { exact: true }).fill(name);
    await page.getByRole("button", { name: "Přidat sport" }).click();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }
  const sports = await (await page.request.get(apiUrl + "/sports")).json();
  expect(sports.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: "FOOTBALL_" + suffix.toUpperCase(), active: true }),
    expect.objectContaining({ code: "BASKETBALL_" + suffix.toUpperCase(), active: true }),
  ]));
  const add = page.getByRole("button", { name: "Přidat sport", exact: true });
  await add.click();
  const draft = creationPanel(page);
  await draft.getByRole("button", { name: "Zavřít panel" }).press("Tab");
  await expect(draft.getByLabel("Název sportu")).toBeFocused();
  await draft.getByLabel("Název sportu").press("Tab");
  await expect(draft.getByLabel("Kód sportu", { exact: true })).toBeFocused();
  await expect(draft.getByLabel("Kód sportu", { exact: true }))
    .toHaveAccessibleDescription("Až 40 znaků. Kód se uloží velkými písmeny a je trvalý.");
  await draft.getByLabel("Název sportu").fill("Neuložený sport");
  await draft.getByLabel("Název sportu").press("Escape");
  await page.getByRole("button", { name: "Pokračovat v úpravách" }).click();
  await expect(draft.getByLabel("Název sportu")).toHaveValue("Neuložený sport");
  await draft.getByLabel("Název sportu").press("Escape");
  await page.getByRole("button", { name: "Zahodit změny" }).click();
  await expect(draft).toHaveCount(0);
  await expect(page.getByRole("rowheader", { name: "Neuložený sport" })).toHaveCount(0);

  const football = dataRow(page, "Fotbal " + suffix);
  await football.getByRole("button", { name: "Upravit", exact: true }).click();
  const renamed = "Fotbal mládež " + suffix;
  const nameCell = page.getByLabel("Název sportu", { exact: true });
  await nameCell.fill(renamed);
  await page.screenshot({ path: testInfo.outputPath("sports-edit.png") });
  await page.getByRole("dialog").getByRole("button", { name: "Uložit změny" }).click();
  const renamedFootball = dataRow(page, renamed);
  await expect(renamedFootball).toBeVisible();
  await renamedFootball.getByRole("button", { name: "Upravit", exact: true }).click();
  const stateCell = page.getByLabel("Stav sportu", { exact: true });
  await stateCell.selectOption("false");
  await page.getByRole("dialog").getByRole("button", { name: "Uložit změny" }).click();
  await expect(renamedFootball.getByText("Neaktivní", { exact: true })).toBeVisible();
  const updatedSports = await (await page.request.get(apiUrl + "/sports")).json();
  expect(updatedSports.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: "FOOTBALL_" + suffix.toUpperCase(), name: renamed, active: false }),
  ]));
  const repeatedClaim = await page.request.post(apiUrl + "/club/setup", {
    headers: await csrfHeaders(), data: { token: setupToken },
  });
  expect(repeatedClaim.status()).toBe(409);
  expect(await repeatedClaim.json()).toMatchObject({ code: "SETUP_ALREADY_COMPLETED" });
  await page.reload();
  await expect(page.getByText(renamed, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("sports.png"), fullPage: true });
  if (testInfo.project.name === "mobile") {
    await page.setViewportSize({ width: 320, height: 720 });
    await add.click();
    await expect(draft.getByLabel("Název sportu")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  }
});
