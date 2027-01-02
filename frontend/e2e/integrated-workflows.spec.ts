import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { dataRow } from "./dataTable";
import { clubDateKey } from "../src/components/events/clubTime";

const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

test("propojí evidovaného hráče, obnoví přístup a uzavře neodehraný zápas před archivací", async ({ page, context }, testInfo) => {
  test.setTimeout(100_000);
  const token = process.env.E2E_SETUP_TOKEN;
  test.skip(!token || testInfo.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Vyžaduje samostatnou čistou testovací databázi s instalačním tokenem.");

  async function post(path: string, data: object, status = 201, request = page.request) {
    const csrfResponse = await request.get(apiUrl + "/auth/csrf");
    expect(csrfResponse.status()).toBe(200);
    const csrf = await csrfResponse.json();
    const response = await request.post(apiUrl + path, { data, headers: { [csrf.headerName]: csrf.token } });
    expect(response.status(), path).toBe(status);
    const body = await response.text();
    return body ? JSON.parse(body) : undefined;
  }

  const admin = { username: "spravce-" + randomUUID().slice(0, 8), password: randomUUID() };
  const member = { username: "clen-" + randomUUID().slice(0, 8), password: randomUUID() };
  await post("/auth/register", admin);
  await post("/auth/login", admin, 200);
  await post("/me/person", { privacyAcknowledged: true, firstName: "Testovací", lastName: "Správce" });
  await post("/club/setup", { token }, 200);
  const player = await post("/players", { person: {
    firstName: "Testovací", lastName: "Hráč", birthDate: "2010-01-01",
  } });

  const memberContext = await context.browser()!.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const memberPage = await memberContext.newPage();
    await post("/auth/register", member, 201, memberPage.request);
    const memberAccount = await post("/auth/login", member, 200, memberPage.request);
    await memberPage.goto("/profile");
    const request = memberPage.getByRole("button", { name: "Požádat o propojení účtu" });
    await request.click();
    await expect(memberPage.getByText("Žádost čeká na ověření správcem klubu.")).toBeVisible();
    await expect(memberPage.getByRole("button", { name: "Uložit osobní údaje" })).toHaveCount(0);
    await memberPage.getByRole("button", { name: "Stáhnout žádost" }).click();
    await expect(memberPage.getByRole("button", { name: "Uložit osobní údaje" })).toBeVisible();
    await request.click();
    await expect(memberPage.getByText("Žádost čeká na ověření správcem klubu.")).toBeVisible();

    await page.goto("/admin/accounts");
    const row = dataRow(page, member.username);
    const openAccount = () => row.getByRole("rowheader").getByRole("button").click();
    await openAccount();
    const card = page.getByRole("article", { name: member.username });
    await expect(card.getByText("Čeká na ověření žádosti o propojení.")).toBeVisible();
    await card.getByLabel("Odůvodnění zamítnutí žádosti", { exact: true }).fill("Chybí ověření člena");
    const position = await page.evaluate(() => ({ document: performance.timeOrigin, scroll: window.scrollY }));
    await card.getByRole("button", { name: "Zamítnout žádost" }).click();
    await expect(row.getByText("Zamítnutá", { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => ({ document: performance.timeOrigin, scroll: window.scrollY }))).toEqual(position);
    await memberPage.getByRole("button", { name: "Obnovit stav žádosti" }).click();
    await expect(memberPage.getByText(/Správce žádost zamítl/)).toBeVisible();
    await request.click();
    await expect(memberPage.getByText("Žádost čeká na ověření správcem klubu.")).toBeVisible();

    await page.reload();
    await openAccount();
    await expect(card.getByText("Čeká na ověření žádosti o propojení.")).toBeVisible();
    await card.getByLabel("Osoba pro propojení", { exact: true }).selectOption(player.personId);
    await card.getByLabel("Odůvodnění propojení", { exact: true }).fill("Totožnost ověřena");
    await card.getByRole("button", { name: "Propojit ověřenou osobu" }).click();
    await expect(row.getByText(/Testovací Hráč/)).toBeVisible();
    expect((await memberPage.request.get(apiUrl + "/auth/me")).status()).toBe(401);
    await post("/auth/login", member, 200, memberPage.request);

    const newPassword = randomUUID();
    await openAccount();
    await card.getByText("Obnovit heslo", { exact: true }).click();
    const passwordDialog = page.getByRole("dialog", { name: "Obnovit heslo" });
    await passwordDialog.getByLabel("Nové heslo", { exact: true }).fill(newPassword);
    await passwordDialog.getByLabel("Odůvodnění obnovy hesla", { exact: true }).fill("Člen doložil totožnost");
    const [reset] = await Promise.all([
      page.waitForResponse((response) => response.url().endsWith("/password-reset") && response.request().method() === "POST"),
      passwordDialog.getByRole("button", { name: "Nastavit nové heslo" }).click(),
    ]);
    expect(reset.status()).toBe(204);
    await expect(passwordDialog).toBeHidden();
    await expect(row).toBeVisible();
    await openAccount();
    await expect(card).toBeVisible();
    expect((await memberPage.request.get(apiUrl + "/auth/me")).status()).toBe(401);
    const restored = await post("/auth/login", { ...member, password: newPassword }, 200, memberPage.request);
    expect(restored.id).toBe(memberAccount.id);
    expect(restored.personId).toBe(player.personId);
  } finally {
    await memberContext.close();
  }

  const start = clubDateKey(new Date(Date.now() - 86_400_000));
  const season = await post("/seasons", {
    name: "Sezóna ukončování", startsOn: start, endsOn: clubDateKey(new Date(Date.now() + 2 * 86_400_000)),
  });
  const sport = await post("/sports", { code: "FOOTBALL", name: "Fotbal" });
  const home = await post("/teams", { sportId: sport.id, name: "Domácí", isClubTeam: true });
  const away = await post("/teams", { sportId: sport.id, name: "Hosté", isClubTeam: false });
  const homeSeason = await post("/team-seasons", { teamId: home.id, seasonId: season.id, displayName: "Domácí" });
  const awaySeason = await post("/team-seasons", { teamId: away.id, seasonId: season.id, displayName: "Hosté" });
  const format = await post("/match-formats", {
    sportId: sport.id, name: "Přátelský", configuration: {
      scoreMode: "SUM_SCORE", allowDraw: true, periodsRequired: false, periodLabel: "Poločas",
      regulationPeriodCount: 2, winsRequired: null, allowOvertime: false, allowShootout: false,
      shootoutWinnerBonus: 0, friendlyForfeitLoserScore: 0, friendlyForfeitWinnerScore: 3,
    },
  });
  const startsAt = Date.now() + 10_000;
  const event = await post("/events", {
    seasonId: season.id, type: "MATCH",
    schedule: { title: "Odložené utkání", startsAt: new Date(startsAt).toISOString(), endsAt: new Date(startsAt + 2_000).toISOString() },
    match: { matchFormatId: format.id, homeTeamSeasonId: homeSeason.id, awayTeamSeasonId: awaySeason.id },
  });
  await post(`/events/${event.event.id}/publish`, { version: event.event.version }, 200);
  await post(`/team-seasons/${homeSeason.id}/player-memberships`, { playerId: player.id, validFrom: start });

  await page.goto("/admin/seasons");
  await page.getByRole("button", { name: "Archivovat sezónu" }).click();
  const blocker = page.getByRole("link", { name: "Odložené utkání" });
  await expect(blocker).toBeVisible();
  await expect(page.getByRole("button", { name: "Potvrdit archivaci" })).toHaveCount(0);
  await expect.poll(() => Date.now(), { timeout: 20_000 }).toBeGreaterThan(startsAt + 2_000);
  await blocker.click();
  await page.getByText("Přidat účastníka", { exact: true }).click();
  await page.getByRole("combobox", { name: /^Hráč/ }).selectOption(player.id);
  await page.getByRole("button", { name: "Přidat hráče" }).click();
  await expect(page.getByText("Hráč přidán k akci.")).toBeVisible();

  await page.getByRole("button", { name: "Označit za neodehranou" }).click();
  await page.getByLabel("Důvod zrušení akce", { exact: true }).fill("Nezpůsobilé hřiště");
  await page.getByRole("button", { name: "Potvrdit zrušení akce" }).click();
  await expect(page.getByText("Zápas · Zrušeno")).toBeVisible();
  await page.goto("/admin/seasons");
  await page.getByRole("button", { name: "Archivovat sezónu" }).click();
  await page.getByRole("button", { name: "Potvrdit archivaci" }).click();
  await expect(page.getByText("Archivovaná", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
