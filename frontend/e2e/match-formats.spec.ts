import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dataRow } from "./dataTable";

const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

// This setup scenario needs its own fresh DB, separate from the other setup specs.
test("správce nastaví formáty dvou sportů a vyřeší souběžnou úpravu", async ({ page, context }, testInfo) => {
  test.setTimeout(120_000);
  const token = process.env.E2E_SETUP_TOKEN;
  test.skip(!token, "Vyžaduje soukromý E2E_SETUP_TOKEN a novou izolovanou databázi.");
  test.skip(testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"), "Jeden setup projekt na jednu čistou databázi.");
  const suffix = randomUUID().slice(0, 8);
  const username = "formats-e2e-" + suffix;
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
  await page.getByLabel("Instalační token", { exact: true }).fill(token!);
  const setup = page.waitForResponse(r => r.url().endsWith("/club/setup") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Převzít správu klubu" }).click();
  expect((await setup).status()).toBe(200);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).role).toBe("ADMIN");

  const sports = ["Fotbal " + suffix, "Basketbal " + suffix];
  await page.goto("/admin/sports");
  for (let i = 0; i < sports.length; i++) {
    await page.getByRole("button", { name: "Přidat sport", exact: true }).click();
    await page.getByLabel("Kód sportu", { exact: true }).fill("FORMAT_" + i + "_" + suffix.toUpperCase());
    await page.getByLabel("Název sportu", { exact: true }).fill(sports[i]);
    await page.getByRole("button", { name: "Přidat sport" }).click();
    await expect(dataRow(page, sports[i])).toBeVisible();
  }

  await page.goto("/admin/match-formats");
  const names = ["Fotbalový formát " + suffix, "Basketbalový formát " + suffix];
  for (let i = 0; i < sports.length; i++) {
    await page.getByRole("button", { name: "Nový formát", exact: true }).click();
    const form = page.getByRole("form", { name: "Nový formát zápasu" });
    await form.getByLabel("Sport formátu").selectOption({ label: sports[i] });
    await form.getByLabel("Název formátu").fill(names[i]);
    await form.getByLabel("Označení části", { exact: true }).fill(i === 0 ? "Poločas" : "Čtvrtina");
    await form.getByLabel("Části základní doby", { exact: true }).fill(i === 0 ? "2" : "4");
    await form.getByLabel("Povinně evidovat části").check();
    if (i === 0) await form.getByLabel("Povolit remízu").check();
    else await form.getByLabel("Povolit prodloužení").check();
    await form.getByLabel("Skóre vítěze", { exact: true }).fill(i === 0 ? "3" : "20");
    await form.getByRole("button", { name: "Vytvořit formát" }).click();
    await expect(dataRow(page, names[i])).toBeVisible();
  }

  const formats = await (await page.request.get(apiUrl + "/match-formats")).json();
  expect(formats.totalElements).toBe("2");
  expect(formats.items.find((f: { name: string }) => f.name === names[1]).configuration.allowOvertime).toBe(true);
  await page.getByLabel("Filtr sportu").selectOption({ label: sports[0] });
  await expect(page.getByRole("rowheader", { name: names[1], exact: true })).toHaveCount(0);
  await expect(page.getByRole("grid", { name: "Evidované formáty" }).getByRole("rowheader")).toHaveCount(1);
  await page.getByLabel("Filtr sportu").selectOption("");
  await expect(dataRow(page, names[1])).toBeVisible();

  const second = await context.newPage();
  await second.goto("/admin/match-formats");
  const firstRow = dataRow(page, names[0]);
  const staleRow = dataRow(second, names[0]);
  await firstRow.getByRole("rowheader").getByRole("button").click();
  const firstCard = page.getByRole("form", { name: "Upravit formát zápasu" });
  await staleRow.getByRole("rowheader").getByRole("button").click();
  const staleCard = second.getByRole("form", { name: "Upravit formát zápasu" });
  const renamed = "Aktuální formát " + suffix;
  await firstCard.getByLabel("Název formátu").fill(renamed);
  await firstCard.getByRole("button", { name: "Uložit formát" }).click();
  await expect(dataRow(page, renamed)).toBeVisible();
  await staleCard.getByLabel("Název formátu").fill("Rozepsaná úprava");
  await staleCard.getByRole("button", { name: "Uložit formát" }).click();
  await expect(staleCard.getByRole("alert")).toBeVisible();
  await expect(staleCard.getByLabel("Název formátu")).toHaveValue("Rozepsaná úprava");
  await staleCard.getByRole("button", { name: "Zahodit úpravy a načíst aktuální stav" }).click();
  await expect(dataRow(second, renamed)).toBeVisible();
  await second.close();

  await dataRow(page, renamed).getByRole("rowheader").getByRole("button").click();
  const drawer = page.getByRole("dialog", { name: `Formát zápasu · ${renamed}` });
  await expect(drawer).toBeVisible();
  const backdrop = await drawer.boundingBox();
  if (backdrop && backdrop.x > 4) {
    await page.mouse.click(backdrop.x / 2, backdrop.y + 40);
    await expect(drawer).toBeHidden();
    await dataRow(page, renamed).getByRole("rowheader").getByRole("button").click();
    await expect(drawer).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `../.verification/p4-${testInfo.project.name}.png`, fullPage: true });
});
