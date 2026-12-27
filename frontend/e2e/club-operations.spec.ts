import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { clubDateKey } from "../src/components/events/clubTime";

const api = process.env.E2E_API_URL ?? "http://localhost:8080/api";
const token = process.env.E2E_SETUP_TOKEN;
const year = Number(clubDateKey(new Date()).slice(0, 4)) + 1;
const december = `${year}-12`;
const calendar = `/calendar?month=${december}`;
const admin = { username: "provoz-" + randomUUID().slice(0, 8), password: randomUUID() };
let seasonId: string;
let personId: string;
let team: string;

async function post(request: APIRequestContext, path: string, data: object, status = 201) {
  const csrf = await request.get(api + "/auth/csrf");
  expect(csrf.status()).toBe(200);
  const { headerName, token } = await csrf.json();
  const response = await request.post(api + path, { data, headers: { [headerName]: token } });
  expect(response.status(), path).toBe(status);
  return response.json();
}

// One fresh club per project. Each test gets its own browser and mutable records.
test.describe.configure({ mode: "serial", timeout: 60_000 });
test.beforeAll(async ({ request }, info) => {
  test.skip(!token || info.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Vyžaduje prázdnou izolovanou databázi a instalační token.");
  await post(request, "/auth/register", admin);
  await post(request, "/auth/login", admin, 200);
  personId = (await post(request, "/me/person", { firstName: "Testovací", lastName: "Správce" })).id;
  await post(request, "/club/setup", { token }, 200);
  const sport = await post(request, "/sports", { name: "Florbal", code: "FLOORBALL" });
  seasonId = (await post(request, "/seasons", {
    name: "Zimní sezóna", startsOn: `${year - 1}-01-01`, endsOn: `${year + 1}-06-01`,
  })).id;
  async function squad(name: string) {
    const club = await post(request, "/teams", { name, sportId: sport.id, isClubTeam: true });
    return (await post(request, "/team-seasons", { teamId: club.id, seasonId, displayName: name })).id;
  }
  team = await squad("Junioři");
  const other = await squad("Dorost");
  await draft(request, "Silvestrovský trénink", 31, team);
  await draft(request, "Kondice dorostu", 29, other);
  await post(request, "/events", {
    seasonId, type: "OTHER", teamSeasonIds: [team, other],
    schedule: { title: "Novoroční pobyt", startsAt: `${december}-31T18:00:00+01:00`,
      endsAt: `${year + 1}-01-02T00:00:00+01:00` },
  });
});

async function draft(request: APIRequestContext, title: string, day: number, squad = team) {
  const date = `${december}-${day}`;
  return (await post(request, "/events", {
    seasonId, type: "TRAINING", teamSeasonIds: [squad],
    schedule: { title, startsAt: date + "T16:00:00+01:00", endsAt: date + "T18:00:00+01:00" },
  })).event;
}

async function fee(request: APIRequestContext, title: string, dueOn = `${december}-15`) {
  return post(request, "/fees", { personId, seasonId, title, amount: "120.50", currency: "CZK", dueOn });
}

test.beforeEach(async ({ page }) => {
  await post(page.request, "/auth/login", admin, 200);
});

test("kombinace týmu a typu akce přežije otevření detailu a návrat", async ({ page }) => {
  await page.goto(calendar);
  const squad = page.getByRole("combobox", { name: "Tým", exact: true });
  const type = page.getByRole("combobox", { name: "Typ akce" });
  await squad.selectOption(team);
  await type.selectOption("TRAINING");
  await expect(page.getByText("Kondice dorostu")).toHaveCount(0);
  await expect(page.getByText("Novoroční pobyt")).toHaveCount(0);
  await page.getByText("Silvestrovský trénink").click();
  await page.getByRole("main").getByRole("link", { name: "Kalendář", exact: true }).click();
  await expect(squad).toHaveValue(team);
  await expect(type).toHaveValue("TRAINING");
  await page.getByRole("button", { name: "Zrušit filtry" }).click();
  await expect(page.getByText("Kondice dorostu")).toBeVisible();
  await expect(page.getByText("Novoroční pobyt")).toBeVisible();
});

test("pobyt přes Nový rok končí o půlnoci a nezabírá další den", async ({ page }) => {
  await page.goto(calendar);
  await expect(page.getByText("Novoroční pobyt")).toBeVisible();
  await page.getByRole("button", { name: "Další měsíc" }).click();
  await expect(page).toHaveURL(new RegExp("month=" + (year + 1) + "-01"));
  const stay = page.getByRole("link", { name: /Novoroční pobyt/ });
  await expect(stay).toHaveCount(1);
  await expect(stay).toContainText("Pokračuje");
  await page.goBack();
  await expect(page.getByText("Silvestrovský trénink")).toBeVisible();
});

test("prázdný filtr se zachová při obnovení a jde zrušit", async ({ page }) => {
  await page.goto(calendar);
  await page.getByRole("combobox", { name: "Typ akce" }).selectOption("MATCH");
  await expect(page).toHaveURL(/type=MATCH/);
  await page.reload();
  await expect(page.getByText("V tomto měsíci nejsou dostupné žádné akce.")).toBeVisible();
  await page.getByRole("button", { name: "Zrušit filtry" }).click();
  await expect(page.getByText("Silvestrovský trénink")).toBeVisible();
});

test("zahození vlastního konceptu zachová ostatní tréninky i filtr", async ({ page }) => {
  const event = await draft(page.request, "Duplicitní termín", 14);
  await page.goto(calendar + "&type=TRAINING");
  await page.getByText("Duplicitní termín").click();
  await page.getByRole("button", { name: "Zahodit koncept" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Zahodit koncept" }).click();
  await expect(page.getByText("Silvestrovský trénink")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Typ akce" })).toHaveValue("TRAINING");
  await expect(page.getByText("Duplicitní termín")).toHaveCount(0);
  expect((await page.request.get(api + "/events/" + event.id)).status()).toBe(404);
});

test("přeplatek o haléř blokuje zápis, po opravě lze doplatit přesně", async ({ page }) => {
  const item = await fee(page.request, "Pronájem haly");
  await page.goto("/admin/fees/" + item.id);
  const amount = page.getByLabel("Částka úhrady");
  const save = page.getByRole("button", { name: "Zapsat úhradu" });
  await amount.fill("120,51");
  await expect(page.getByText("Částka překračuje zůstatek.")).toBeVisible();
  await expect(save).toBeDisabled();
  await amount.fill("120,50");
  await expect(page.getByText("Po zápisu zbude 0,00 CZK")).toBeVisible();
  await save.click();
  await expect(page.getByRole("heading", { name: "Zaplaceno", exact: true })).toBeVisible();
  const detail = await (await page.request.get(api + "/fees/" + item.id)).json();
  expect(detail.payments).toHaveLength(1);
  expect(detail.assessment.balance).toBe("0.00");
});

test("zrušený předpis po obnovení zůstane v historii bez možnosti platit", async ({ page }) => {
  const item = await fee(page.request, "Odvolaný turnaj");
  await page.goto("/admin/fees/" + item.id);
  await page.getByRole("button", { name: "Zrušit předpis" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Zrušit předpis" }).click();
  const cancelled = page.getByRole("heading", { name: "Zrušeno" });
  await expect(cancelled).toBeVisible();
  await page.reload();
  await expect(cancelled).toBeVisible();
  await expect(page.getByRole("button", { name: "Zapsat úhradu" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Upravit předpis" })).toHaveCount(0);
});

test("po splatnosti se zobrazí jen dluhy, nikoli dnešní splatnost ani uhrazený předpis", async ({ page }) => {
  const today = clubDateKey(new Date());
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  await fee(page.request, "Dnešní splatnost", today);
  await fee(page.request, "Dlužné startovné", yesterday);
  const paid = await fee(page.request, "Uhrazená doprava", yesterday);
  await post(page.request, "/fees/" + paid.id + "/payments", {
    id: randomUUID(), amount: "120.50", assessmentVersion: paid.version, paidOn: today,
  });
  await page.goto("/admin/fees");
  await expect(page.getByText("Uhrazená doprava", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Po splatnosti", exact: true }).click();
  await expect(page.getByText("Dlužné startovné", { exact: true })).toBeVisible();
  await expect(page.getByText("Dnešní splatnost", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Uhrazená doprava", { exact: true })).toHaveCount(0);
});
