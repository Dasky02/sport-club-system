import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { clubDateKey } from "../src/components/events/clubTime";

const api = process.env.E2E_API_URL ?? "http://localhost:8080/api";

test("P7: správce vystaví předpis, zaúčtuje a stornuje úhrady a vlastník i rodič vidí zůstatek", async ({ page, browser, baseURL }, testInfo) => {
  test.setTimeout(120_000);
  const token = process.env.E2E_SETUP_TOKEN;
  test.skip(!token || testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Vyžaduje samostatnou čistou databázi s instalačním tokenem.");

  async function mutate(path: string, data: object, status = 201, method = "POST") {
    const csrfResponse = await page.request.get(api + "/auth/csrf");
    expect(csrfResponse.status()).toBe(200);
    const csrf = await csrfResponse.json();
    const response = await page.request.fetch(api + path, { method, data, headers: { [csrf.headerName]: csrf.token } });
    expect(response.status(), path).toBe(status);
    const body = await response.text();
    return body ? JSON.parse(body) : undefined;
  }

  const admin = { username: "spravce-" + randomUUID().slice(0, 8), password: randomUUID() };
  await mutate("/auth/register", admin);
  await mutate("/auth/login", admin, 200);
  await mutate("/me/person", { firstName: "Testovací", lastName: "Správce" });
  await mutate("/club/setup", { token }, 200);
  const season = await mutate("/seasons", { name: "Sezóna příspěvků", startsOn: "2020-01-01", endsOn: "2030-01-01" });
  const player = await mutate("/players", { person: { firstName: "Testovací", lastName: "Dítě", birthDate: "2010-01-01" } });
  const parent = await mutate("/persons", { firstName: "Testovací", lastName: "Rodič" });
  const parentLogin = { username: "rodic-" + randomUUID().slice(0, 8), password: randomUUID() };
  await mutate("/admin/users", { ...parentLogin, personId: parent.id, accountType: "STANDARD" });
  await mutate(`/players/${player.id}/guardians/${parent.id}`, { reason: "Testovací vazba" }, 200, "PUT");
  const childLogin = { username: "dite-" + randomUUID().slice(0, 8), password: randomUUID() };
  const child = await mutate("/admin/users", { ...childLogin, personId: player.personId, accountType: "CHILD" });
  await mutate(`/admin/users/${child.id}/activate`, { reason: "Testovací aktivace" }, 200);

  const memberContext = await browser.newContext({ baseURL });
  const memberPage = await memberContext.newPage();
  await memberPage.goto("/login");
  await memberPage.getByLabel("Uživatelské jméno").fill(parentLogin.username);
  await memberPage.getByLabel("Heslo").fill(parentLogin.password);
  await memberPage.getByRole("button", { name: "Přihlásit se" }).click();
  await memberPage.waitForURL("**/dashboard");
  await expect(memberPage.getByRole("heading", { name: "Přehled", exact: true })).toBeVisible();
  const menu = memberPage.getByRole("button", { name: "Menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await memberPage.getByRole("link", { name: "Příspěvky", exact: true }).click();
  await expect(memberPage.getByText("Žádné předpisy k zobrazení.")).toBeVisible();

  await page.goto("/admin/fees");
  await page.getByRole("button", { name: "Nový předpis", exact: true }).click();
  await page.getByLabel("Osoba", { exact: true }).selectOption(parent.id);
  await page.getByLabel("Sezóna", { exact: true }).selectOption(season.id);
  await page.getByLabel("Název předpisu").fill("Vlastní testovací příspěvek");
  await page.getByLabel("Částka", { exact: true }).fill("250");
  await page.getByLabel("Splatnost", { exact: true }).fill(clubDateKey(new Date()));
  await page.getByRole("button", { name: "Vystavit předpis" }).click();
  await expect(page.getByRole("heading", { name: "Vlastní testovací příspěvek" })).toBeVisible();
  await memberPage.bringToFront();
  await memberPage.getByRole("link", { name: "Vlastní testovací příspěvek" }).click({ timeout: 20_000 });
  await expect(memberPage.getByRole("region", { name: "Stav předpisu" }).getByText("250,00 CZK", { exact: true }).first()).toBeVisible();
  await memberContext.close();

  await page.goto("/admin/fees");
  await page.getByRole("button", { name: "Nový předpis", exact: true }).click();
  await page.getByLabel("Osoba", { exact: true }).selectOption(player.personId);
  await page.getByLabel("Sezóna", { exact: true }).selectOption(season.id);
  await page.getByLabel("Název předpisu").fill("Testovací příspěvek");
  await page.getByLabel("Částka", { exact: true }).fill("1000,00");
  await page.getByLabel("Splatnost", { exact: true }).fill(clubDateKey(new Date()));
  await page.getByRole("button", { name: "Vystavit předpis" }).click();
  await expect(page.getByRole("heading", { name: "Nezaplaceno" })).toBeVisible();
  const feeId = page.url().split("/").at(-1);
  await page.getByRole("button", { name: "Upravit předpis" }).click();
  await page.getByLabel("Název předpisu").fill("Upravený testovací příspěvek");
  await page.getByRole("button", { name: "Uložit změny" }).click();
  await expect(page.getByRole("heading", { name: "Upravený testovací příspěvek" })).toBeVisible();
  await page.getByRole("link", { name: "Všechny předpisy" }).click();
  const assessments = page.getByRole("grid", { name: "Předpisy" });
  await assessments.getByRole("row").filter({ hasText: "Upravený testovací příspěvek" }).getByRole("button", { name: "Upravit", exact: true }).click();
  const editor = page.getByRole("dialog");
  await editor.getByRole("textbox", { name: "Název předpisu" }).fill("Upravený příspěvek v tabulce");
  await editor.getByRole("button", { name: "Uložit změny" }).click();
  await expect(assessments.getByRole("rowheader", { name: "Upravený příspěvek v tabulce" })).toBeVisible();
  await page.getByRole("link", { name: "Detail předpisu Upravený příspěvek v tabulce" }).click();
  await expect(page.getByRole("heading", { name: "Upravený příspěvek v tabulce" })).toBeVisible();
  await mutate(`/seasons/${season.id}/archive`, {}, 200);
  const balance = page.getByRole("region", { name: "Stav předpisu" });
  const paymentRequests: string[] = [];
  await page.route(/\/payments\/[^/]+$/, (route) => route.abort("failed"), { times: 1 });
  await page.route(`**/fees/${feeId}/payments`, async (route) => {
    if (route.request().method() === "POST") {
      paymentRequests.push(route.request().postData() ?? "");
      if (paymentRequests.length === 1) {
        const response = await route.fetch();
        expect(response.status()).toBe(201);
        await route.abort("failed");
        return;
      }
    }
    await route.continue();
  });
  for (const [amount, ref, expectedStatus] of [["400", "Doklad A", "Částečně zaplaceno"], ["600", "Doklad B", "Zaplaceno"]]) {
    await page.getByLabel("Částka úhrady").fill(amount);
    await page.getByLabel("Reference platby").fill(ref);
    await page.getByRole("button", { name: "Zapsat úhradu" }).click();
    if (ref === "Doklad A") {
      await expect(page.getByText(/Stav platby se nepodařilo ověřit/)).toBeVisible();
      expect(paymentRequests).toHaveLength(1);
      await expect(page.getByRole("button", { name: "Načíst aktuální stav" })).toBeDisabled();
      if (testInfo.project.name === "mobile") {
        await page.reload();
        await expect(page.getByText(/Předchozí úhrada.*je v historii/)).toBeVisible();
        await expect(page.getByRole("row").filter({ hasText: "Doklad A" })).toHaveCount(1);
      } else {
        await page.getByRole("button", { name: "Zopakovat stejný zápis" }).click();
      }
    }
    await expect(balance.getByRole("heading", { name: expectedStatus, exact: true })).toBeVisible();
  }
  if (testInfo.project.name === "mobile") {
    expect(paymentRequests).toHaveLength(2);
  } else {
    expect(paymentRequests).toHaveLength(3);
    expect(paymentRequests[0]).toBe(paymentRequests[1]);
  }
  await page.getByRole("grid", { name: "Historie úhrad" }).getByRole("row").filter({ hasText: "Doklad B" })
    .getByRole("button", { name: "Stornovat úhradu" }).click();
  await page.getByRole("dialog", { name: "Storno úhrady" }).getByLabel("Důvod storna", { exact: true }).fill("Chybná evidence");
  await page.getByRole("button", { name: "Potvrdit storno" }).click();
  await expect(page.getByRole("grid", { name: "Historie úhrad" }).getByRole("gridcell", { name: "Chybná evidence" })).toBeVisible();
  await expect(balance.getByText("600,00 CZK", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await mutate("/auth/logout", {}, 200);
  await mutate("/auth/login", parentLogin, 200);
  await page.goto(`/my-children/${player.id}`);
  await page.getByRole("link", { name: "Příspěvky dítěte" }).click();
  await page.getByRole("link", { name: "Upravený příspěvek v tabulce" }).click();
  await expect(balance.getByText("600,00 CZK", { exact: true })).toBeVisible();
  await expect(page.getByText(/Stornováno/)).toBeVisible();
  await expect(page.getByText("Chybná evidence", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Zapsat úhradu" })).toHaveCount(0);
  await page.getByRole("link", { name: /Zpět na příspěvky dítěte/ }).click();
  await expect(page).toHaveURL(new RegExp(`/my-children/${player.id}/fees$`));
  await expect(page.getByRole("heading", { name: "Příspěvky dítěte" })).toBeVisible();

  await mutate("/auth/logout", {}, 200);
  await mutate("/auth/login", childLogin, 200);
  await page.goto(`/fees/${feeId}`);
  await expect(page.getByRole("heading", { name: "Tato stránka je dostupná pouze běžnému účtu." })).toBeVisible();
  const childMenu = page.getByRole("button", { name: "Menu", exact: true });
  if (await childMenu.isVisible()) await childMenu.click();
  await expect(page.getByRole("navigation", { name: "Hlavní navigace" }).getByRole("link", { name: "Kalendář" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Příspěvky", exact: true })).toHaveCount(0);
  expect((await page.request.get(`${api}/fees/${feeId}`)).status()).toBe(403);
});
