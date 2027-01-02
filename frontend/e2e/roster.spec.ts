import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dataRow, creationPanel } from "./dataTable";

const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

// This opt-in scenario claims one isolated club. Run each project on a fresh DB;
// do not combine it with the separate one-time club-setup spec on that same DB.
test("jediný správce, dva sporty, offline hráči a zachovaná historie členství", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const token = process.env.E2E_SETUP_TOKEN;
  test.skip(!token, "Vyžaduje soukromý E2E_SETUP_TOKEN a novou izolovanou databázi.");
  test.skip(testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Jeden setup projekt na jednu čistou databázi.");
  const suffix = randomUUID().slice(0, 8);
  const username = "roster-e2e-" + suffix;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" }).format(new Date());
  const day = (offset: number) => new Date(Date.parse(today + "T12:00:00Z") + offset * 86_400_000).toISOString().slice(0, 10);
  const startsOn = day(-30);
  const endsOn = day(365);
  const seasonName = "Sezóna " + suffix;
  const names = ["Fotbal " + suffix, "Basketbal " + suffix];
  const teamNames = ["Fotbal U15 " + suffix, "Basketbal U15 " + suffix];
  const displayNames = ["Fotbal sezónní " + suffix, "Basketbal sezónní " + suffix];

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
  await page.getByLabel("Příjmení", { exact: true }).fill("Trenér");
  const onboardingDone = page.waitForResponse(response => response.url().endsWith("/me/person") && response.request().method() === "POST");
  await page.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }).check();
  await page.getByRole("button", { name: "Uložit osobní údaje" }).click();
  expect((await onboardingDone).status()).toBe(201);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).profileState).toBe("COMPLETE");
  await page.goto("/setup");
  await page.getByLabel("Instalační token", { exact: true }).fill(token!);
  const setupDone = page.waitForResponse(response => response.url().endsWith("/club/setup") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Převzít správu klubu" }).click();
  expect((await setupDone).status()).toBe(200);
  await expect.poll(async () => (await (await page.request.get(apiUrl + "/auth/me")).json()).role).toBe("ADMIN");
  await page.goto("/admin/sports");
  for (let index = 0; index < names.length; index++) {
    await page.getByRole("button", { name: "Přidat sport", exact: true }).click();
    await page.getByLabel("Kód sportu", { exact: true }).fill((index === 0 ? "FOOTBALL_" : "BASKETBALL_") + suffix.toUpperCase());
    await page.getByLabel("Název sportu", { exact: true }).fill(names[index]);
    await page.getByRole("button", { name: "Přidat sport" }).click();
    await expect(dataRow(page, names[index])).toBeVisible();
  }
  const sports = (await (await page.request.get(apiUrl + "/sports")).json()).items as { id: string; name: string }[];

  await page.goto("/admin/seasons");
  await page.getByRole("button", { name: "Nová sezóna", exact: true }).click();
  await page.getByLabel("Název sezóny", { exact: true }).fill(seasonName);
  await page.getByLabel("Začátek sezóny", { exact: true }).fill(startsOn);
  await page.getByLabel("Konec sezóny", { exact: true }).fill(endsOn);
  await page.getByRole("button", { name: "Vytvořit sezónu" }).click();
  await expect(dataRow(page, seasonName)).toBeVisible();
  const season = (await (await page.request.get(apiUrl + "/seasons")).json()).items[0] as { id: string };
  await page.goto("/admin/teams");
  for (let index = 0; index < teamNames.length; index++) {
    await page.getByRole("button", { name: "Nový tým", exact: true }).click();
    const form = creationPanel(page);
    await form.getByLabel("Název týmu", { exact: true }).fill(teamNames[index]);
    await form.getByLabel("Sport týmu").selectOption(sports.find(sport => sport.name === names[index])!.id);
    await page.getByRole("button", { name: "Vytvořit tým" }).click();
    await expect(dataRow(page, teamNames[index])).toBeVisible();
    const teams = (await (await page.request.get(apiUrl + "/teams")).json()).items as { id: string; name: string }[];
    await page.getByRole("button", { name: "Zařadit do sezóny", exact: true }).click();
    const seasonForm = creationPanel(page);
    await seasonForm.getByLabel("Tým k zařazení").selectOption(teams.find(team => team.name === teamNames[index])!.id);
    await seasonForm.getByLabel("Sezóna pro tým").selectOption(season.id);
    await seasonForm.getByLabel("Název týmu v sezóně").fill(displayNames[index]);
    await page.getByRole("button", { name: "Zařadit tým do sezóny" }).click();
    await expect(dataRow(page, displayNames[index])).toBeVisible();
  }
  const teamSeasons = (await (await page.request.get(apiUrl + "/team-seasons")).json()).items as { id: string; teamId: string; displayName: string }[];
  const teamIds = displayNames.map(name => teamSeasons.find(team => team.displayName === name)!.id);
  await page.goto("/admin/players");
  for (const name of ["Alex", "Sam"]) {
    await page.getByRole("button", { name: "Přidat hráče", exact: true }).click();
    const form = page.getByRole("form", { name: "Nový hráč", exact: true });
    await form.getByLabel("Jméno", { exact: true }).fill(name);
    await form.getByLabel("Příjmení", { exact: true }).fill("Testovací " + suffix);
    await form.getByLabel("Datum narození", { exact: true }).fill("2012-02-03");
    await form.getByLabel("E-mail", { exact: true }).fill(name.toLowerCase() + "@example.test");
    await form.getByRole("button", { name: "Vytvořit hráče" }).click();
    const assignment = page.getByRole("dialog", { name: /^Přiřadit do týmu/ });
    await assignment.getByRole("button", { name: "Zavřít panel" }).click();
    const row = page.getByRole("grid", { name: "Evidovaní hráči" }).getByRole("row", { name: name + " Testovací " + suffix, exact: true });
    await expect(row.getByRole("gridcell", { name: name.toLowerCase() + "@example.test" })).toBeVisible();
  }
  const firstPlayer = page.getByRole("grid", { name: "Evidovaní hráči" }).getByRole("row", { name: "Alex Testovací " + suffix, exact: true });
  const rowBeforeError = await firstPlayer.boundingBox();
  await firstPlayer.getByRole("button", { name: "Upravit", exact: true }).click();
  const editor = page.getByRole("dialog");
  const firstName = editor.getByRole("textbox", { name: "Jméno", exact: true });
  await firstName.fill("");
  const saveEditor = editor.getByRole("button", { name: "Uložit změny" });
  await saveEditor.click();
  const errorPopup = page.locator(".MuiSnackbar-anchorOriginTopCenter");
  await expect(errorPopup.getByRole("alert")).toContainText("Vyplňte jméno.");
  await expect(errorPopup).toHaveCSS("position", "fixed");
  await expect(firstName).toHaveAttribute("aria-invalid", "true");
  await errorPopup.getByRole("button", { name: "Zavřít chybu" }).click();
  await expect(errorPopup).toBeHidden();
  await expect(firstName).toHaveValue("");
  await saveEditor.click();
  await expect(errorPopup.getByRole("alert")).toBeVisible();
  await editor.getByRole("button", { name: "Zrušit", exact: true }).click();
  await page.getByRole("button", { name: "Zahodit změny" }).click();
  await expect(errorPopup).toBeHidden();

  await expect(editor).toBeHidden();
  expect((await firstPlayer.boundingBox())?.height).toBe(rowBeforeError?.height);
  const heading = page.getByRole("heading", { name: "Hráči a osoby" });
  const before = await heading.boundingBox();
  await firstPlayer.getByRole("button", { name: "Upravit", exact: true }).click();
  await editor.getByLabel("E-mail", { exact: true }).fill("alex.upraveny@example.test");
  await saveEditor.click();
  await expect(firstPlayer.getByRole("gridcell", { name: "alex.upraveny@example.test" })).toBeVisible();
  const notice = page.getByRole("status").filter({ hasText: "Osobní údaje byly uloženy." });
  await expect(notice).toBeVisible();
  await expect(page.getByRole("main").getByText("Osobní údaje byly uloženy.")).toHaveCount(0);
  expect((await heading.boundingBox())?.y).toBe(before?.y);
  await page.getByRole("button", { name: "Zavřít potvrzení" }).click();
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(firstPlayer.getByRole("gridcell", { name: "alex.upraveny@example.test" })).toBeVisible();
  const players = (await (await page.request.get(apiUrl + "/players")).json()).items as { id: string; firstName: string }[];
  const playerIds = ["Alex", "Sam"].map(name => players.find(player => player.firstName === name)!.id);
  const me = await (await page.request.get(apiUrl + "/auth/me")).json() as { id: string };
  for (let index = 0; index < teamIds.length; index++) {
    await page.goto("/admin/teams/" + teamIds[index]);
    await page.getByRole("button", { name: "Přidat trenéra", exact: true }).click();
    const coach = creationPanel(page);
    await coach.getByLabel("Trenér", { exact: true }).selectOption(me.id);
    await page.getByRole("button", { name: "Přidat trenéra", exact: true }).click();
    await expect(dataRow(page, /Testovací Trenér/)).toBeVisible();
    await page.getByRole("button", { name: "Přidat hráče", exact: true }).click();
    const form = creationPanel(page);
    await form.getByLabel("Hráč", { exact: true }).selectOption(playerIds[index]);
    await page.getByRole("button", { name: "Přidat hráče do týmu" }).click();
    await expect(dataRow(page, ["Alex", "Sam"][index] + " Testovací " + suffix)).toBeVisible();
  }
  const context = await (await page.request.get(apiUrl + "/me/context")).json();
  expect(context.teamContexts.map((team: { teamSeasonId: string }) => team.teamSeasonId).sort()).toEqual([...teamIds].sort());
  expect(context.children).toEqual([]);
  expect((await (await page.request.get(apiUrl + "/admin/coach-candidates")).json()).totalElements).toBe("1");

  // A base-team rename must not overwrite the historic, separately stored season name.
  await page.goto("/admin/teams");
  const football = dataRow(page, teamNames[0]);
  await football.getByRole("button", { name: "Upravit", exact: true }).click();
  const teamName = page.getByLabel("Název týmu", { exact: true });
  await teamName.fill("Přejmenovaný " + teamNames[0]);
  await saveEditor.click();
  await expect(dataRow(page, "Přejmenovaný " + teamNames[0])).toBeVisible();
  await expect(dataRow(page, displayNames[0])).toBeVisible();

  // End the old membership today and create a current one in the other sport.
  await page.goto("/admin/teams/" + teamIds[0]);
  const old = dataRow(page, "Alex Testovací " + suffix);
  await old.getByRole("button", { name: "Upravit", exact: true }).click();
  const endDate = page.getByLabel("Konec členství", { exact: true });
  await endDate.fill(today);
  await saveEditor.click();
  await expect(old.getByText(today, { exact: false })).toBeVisible();
  await page.goto("/admin/teams/" + teamIds[1]);
  await page.getByRole("button", { name: "Přidat hráče", exact: true }).click();
  const next = creationPanel(page);
  await next.getByLabel("Hráč", { exact: true }).selectOption(playerIds[0]);
  await next.getByLabel("Začátek členství").fill(today);
  await page.getByRole("button", { name: "Přidat hráče do týmu" }).click();
  await expect(dataRow(page, "Alex Testovací " + suffix)).toBeVisible();
  await page.goto("/players/" + playerIds[0]);
  await expect(page.getByRole("heading", { name: "Alex Testovací " + suffix, level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Historie členství" })).toBeVisible();
  for (const [index, teamId] of teamIds.entries()) {
    await expect(page.getByRole("link", { name: displayNames[index] })).toHaveAttribute("href", "/teams/" + teamId);
  }
  const basic = await (await page.request.get(apiUrl + "/players/" + playerIds[0])).json();
  expect(Object.keys(basic).sort()).toEqual(["firstName", "id", "lastName"]);
  await page.goto("/teams/" + teamIds[0]);
  await expect(page.getByText("Ke zvolenému dni není na soupisce žádný hráč.", { exact: true })).toBeVisible();
  await page.getByLabel("Soupiska ke dni").fill(day(-1));
  await page.getByRole("form", { name: "Datum soupisky" }).getByRole("button", { name: "Zobrazit" }).click();
  await expect(page.getByRole("link", { name: "Alex Testovací " + suffix })).toHaveAttribute("href", "/players/" + playerIds[0]);

  await page.goto("/admin/seasons");
  const card = dataRow(page, seasonName);
  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(card.getByRole("button", { name: "Archivovat sezónu" })).toBeInViewport({ ratio: 0.99 });
  }
  await card.getByRole("button", { name: "Archivovat sezónu" }).click();
  await page.getByRole("dialog", { name: "Archivace sezóny" }).getByRole("button", { name: "Potvrdit archivaci" }).click();
  await expect(card.getByText("Archivovaná", { exact: true })).toBeVisible();
  await page.goto("/admin/teams/" + teamIds[1]);
  await expect(page.getByText("Archivovaná sezóna. Členství jsou dostupná ke čtení.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Přidat hráče do týmu" })).toHaveCount(0);
  const csrf = await (await page.request.get(apiUrl + "/auth/csrf")).json() as { headerName: string; token: string };
  const locked = await page.request.post(apiUrl + "/team-seasons/" + teamIds[1] + "/player-memberships", { headers: { [csrf.headerName]: csrf.token }, data: { playerId: playerIds[0], validFrom: today, validTo: null } });
  expect(locked.status()).toBe(409);
  expect(await locked.json()).toMatchObject({ code: "CONFIGURATION_LOCKED" });
  await page.goto("/teams/" + teamIds[1]);
  await expect(page.getByRole("link", { name: "Alex Testovací " + suffix })).toHaveAttribute("href", "/players/" + playerIds[0]);
  await expect(page.getByRole("link", { name: "Sam Testovací " + suffix })).toHaveAttribute("href", "/players/" + playerIds[1]);
  const roster = await (await page.request.get(apiUrl + "/team-seasons/" + teamIds[1] + "/players")).json();
  expect(roster.totalElements).toBe("2");
  for (const entry of roster.items) expect(Object.keys(entry).sort()).toEqual(["firstName", "lastName", "membershipId", "playerId", "validFrom", "validTo"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("roster.png"), fullPage: true });
});
