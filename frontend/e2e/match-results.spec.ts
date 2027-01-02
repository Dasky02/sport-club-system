import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dataRow } from "./dataTable";
import { clubDateKey } from "../src/components/events/clubTime";

const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

test("P6: uloží, potvrdí a opraví výsledek se statistikou hráče", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const token = process.env.E2E_SETUP_TOKEN;
  test.skip(!token || testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Vyžaduje samostatnou čistou testovací databázi s instalačním tokenem.");

  async function post(path: string, data: object, status = 201) {
    const csrfResponse = await page.request.get(apiUrl + "/auth/csrf");
    expect(csrfResponse.status()).toBe(200);
    const csrf = await csrfResponse.json();
    const result = await page.request.post(apiUrl + path, { data, headers: { [csrf.headerName]: csrf.token } });
    expect(result.status(), path).toBe(status);
    return await result.json();
  }

  const account = { username: "vysledky-" + randomUUID().slice(0, 8), password: randomUUID() };
  await post("/auth/register", account);
  await post("/auth/login", account, 200);
  await post("/me/person", { privacyAcknowledged: true, firstName: "Testovací", lastName: "Správce" });
  await post("/club/setup", { token }, 200);
  const sport = await post("/sports", { code: "FOOTBALL", name: "Fotbal" });
  const now = Date.now();
  const season = await post("/seasons", {
    name: "Sezóna výsledků", startsOn: clubDateKey(new Date(now - 86_400_000)), endsOn: clubDateKey(new Date(now + 2 * 86_400_000)),
  });
  const home = await post("/teams", { sportId: sport.id, name: "Domácí", isClubTeam: true });
  const away = await post("/teams", { sportId: sport.id, name: "Hosté", isClubTeam: false });
  const homeSeason = await post("/team-seasons", { teamId: home.id, seasonId: season.id, displayName: "Domácí" });
  const awaySeason = await post("/team-seasons", { teamId: away.id, seasonId: season.id, displayName: "Hosté" });
  const player = await post("/players", { person: { firstName: "Testovací", lastName: "Hráč", birthDate: "2010-01-01" } });
  await post(`/team-seasons/${homeSeason.id}/player-memberships`, {
    playerId: player.id, validFrom: clubDateKey(new Date(now - 86_400_000)),
  });
  const second = await post("/players", { person: { firstName: "Druhý", lastName: "Hráč", birthDate: "2010-02-01" } });
  await post(`/team-seasons/${homeSeason.id}/player-memberships`, {
    playerId: second.id, validFrom: clubDateKey(new Date(now - 86_400_000)),
  });
  await page.goto("/admin/statistic-definitions");
  await page.getByRole("button", { name: "Nová definice", exact: true }).click();
  await page.getByLabel("Sport", { exact: true }).selectOption(sport.id);
  await page.getByLabel("Název statistiky", { exact: true }).fill("Góly");
  await page.getByLabel("Nejnižší hodnota", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Přidat definici" }).click();
  await expect(dataRow(page, "Góly")).toBeVisible();
  const format = await post("/match-formats", {
    sportId: sport.id, name: "Dva poločasy", configuration: {
      scoreMode: "SUM_SCORE", allowDraw: true, periodsRequired: true, periodLabel: "Poločas",
      regulationPeriodCount: 2, winsRequired: null, allowOvertime: false, allowShootout: false,
      shootoutWinnerBonus: 0, friendlyForfeitLoserScore: 0, friendlyForfeitWinnerScore: 3,
    },
  });
  const endsAt = Date.now() + 14_000;
  const created = await post("/events", {
    seasonId: season.id, type: "MATCH", teamSeasonIds: [homeSeason.id],
    schedule: {
      title: "Přátelské utkání", startsAt: new Date(endsAt - 4_000).toISOString(), endsAt: new Date(endsAt).toISOString(),
    },
    match: { matchFormatId: format.id, homeTeamSeasonId: homeSeason.id, awayTeamSeasonId: awaySeason.id },
  });
  const eventId: string = created.event.id;
  await post(`/events/${eventId}/publish`, { version: created.event.version }, 200);
  await expect.poll(() => Date.now(), { timeout: 20_000 }).toBeGreaterThan(endsAt);
  await page.goto(`/events/${eventId}`);
  const result = page.locator("#vysledek");
  const complete = page.getByRole("button", { name: "Označit jako dokončenou" });
  await expect(complete).toHaveCount(0);
  await dataRow(page, /^Testovací Hráč/).getByRole("rowheader").getByRole("button").click();
  const attendance = page.getByRole("region", { name: "Docházka hráče Testovací Hráč" });
  await attendance.getByRole("radio", { name: "Přítomen", exact: true }).check();
  await attendance.getByLabel("Nastoupil(a)").selectOption("true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await attendance.getByRole("button", { name: "Uložit docházku" }).click();
  await expect(page.getByText("Docházka uložena.", { exact: true })).toBeVisible();
  await result.getByLabel("Testovací Hráč · Góly").fill("2");
  await result.getByRole("button", { name: "Přidat část" }).click();
  await result.getByRole("button", { name: "Přidat část" }).click();
  await result.getByLabel("Skóre domácích").nth(0).fill("2");
  await result.getByLabel("Skóre domácích").nth(1).fill("1");
  await result.getByLabel("Skóre hostů").nth(0).fill("1");
  await result.getByLabel("Skóre hostů").nth(1).fill("0");
  await result.getByRole("button", { name: "Uložit návrh" }).click();
  await expect(result.getByText("3 : 1", { exact: true })).toBeVisible();
  const checks = result.getByRole("region", { name: "Před potvrzením doplňte údaje účastníků" });
  const secondRow = dataRow(page, /^Druhý Hráč/);
  const secondEditor = page.getByRole("region", { name: "Docházka hráče Druhý Hráč" });
  await expect(checks).toContainText(/Druhý Hráč.*Chybí docházka/);
  await expect(secondRow).toContainText("Chybí docházka");
  await expect(result.getByRole("button", { name: "Potvrdit výsledek" })).toBeDisabled();
  await checks.getByRole("link", { name: "Přejít k účastníkům" }).click();
  await secondRow.getByRole("rowheader").getByRole("button").click();
  await secondEditor.getByRole("radio", { name: "Přítomen", exact: true }).check();
  await secondEditor.getByRole("button", { name: "Uložit docházku" }).click();
  await expect(checks).toContainText(/Druhý Hráč.*Chybí údaj o nastoupení/);
  await secondRow.getByRole("rowheader").getByRole("button").click();
  await secondEditor.getByLabel("Nastoupil(a)").selectOption("false");
  await secondEditor.getByRole("button", { name: "Uložit docházku" }).click();
  await expect(checks).toHaveCount(0);
  await result.getByRole("button", { name: "Potvrdit výsledek" }).click();
  await expect(page.getByText("Výsledek potvrzen.", { exact: true })).toBeVisible();
  await expect(page.getByText("Zápas · Dokončeno", { exact: true })).toBeVisible();
  await expect(complete).toHaveCount(0);
  await result.getByText("Připravit opravu výsledku", { exact: true }).click();
  await result.getByLabel("Skóre domácích").nth(1).fill("0");
  await result.getByLabel("Důvod (povinný)", { exact: true }).fill("Oprava zápisu druhého poločasu");
  await result.getByRole("button", { name: "Uložit návrh" }).click();
  await result.getByRole("button", { name: "Potvrdit výsledek" }).click();
  await expect(page.getByText("Výsledek potvrzen.", { exact: true })).toBeVisible();
  await expect(result.getByText("2 : 1", { exact: true }).first()).toBeVisible();
  await result.getByText("Historie výsledku", { exact: true }).click();
  await expect(result.getByText("Revize 1 · Potvrzená")).toBeVisible();
  await expect(result.getByText("3 : 1", { exact: true })).toBeVisible();
  const statistics = result.getByRole("grid", { name: "Uložené statistiky" }).first();
  const goals = statistics.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Testovací Hráč", exact: true }) });
  if (testInfo.project.name === "mobile") {
    await expect(goals).toHaveAccessibleName("Testovací Hráč Statistika Góly Hodnota 2");
  } else {
    await expect(goals.getByRole("gridcell", { name: "Góly", exact: true })).toBeVisible();
    await expect(goals.getByRole("gridcell", { name: "2", exact: true })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

  await page.goto(`/players/${player.id}`);
  await expect(page.getByText("Skutečná nastoupení: 1", { exact: true })).toBeVisible();
  const playerGoals = page.getByRole("grid", { name: "Výsledky statistik" }).getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: "Góly", exact: true }) });
  if (testInfo.project.name === "mobile") {
    await expect(playerGoals).toHaveAccessibleName(/Hodnota 2 Počet záznamů 1$/);
  } else {
    await expect(playerGoals.getByRole("gridcell", { name: "2", exact: true })).toBeVisible();
  }
  await page.goto(`/teams/${homeSeason.id}`);
  await expect(page.getByText("Výhry 1 · Remízy 0 · Prohry 0 · Skóre 2 : 1", { exact: true })).toBeVisible();
});
