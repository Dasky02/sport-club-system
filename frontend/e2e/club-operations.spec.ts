import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { clubDateKey } from "../src/components/events/clubTime";

const api = process.env.E2E_API_URL ?? "http://localhost:8080/api";
const token = process.env.E2E_SETUP_TOKEN;
const year = Number(clubDateKey(new Date()).slice(0, 4)) + 1;
const december = `${year}-12`;
const calendar = `/calendar?month=${december}`;
const admin = { username: "provoz-" + randomUUID().slice(0, 8), password: randomUUID() };
let session: Awaited<ReturnType<APIRequestContext["storageState"]>>;
let seasonId: string;
let personId: string;
let team: string;
let squadWithPlayer: string;

async function post(request: APIRequestContext, path: string, data: object, status = 201) {
  const csrf = await request.get(api + "/auth/csrf");
  expect(csrf.status()).toBe(200);
  const { headerName, token } = await csrf.json();
  const response = await request.post(api + path, { data, headers: { [headerName]: token } });
  expect(response.status(), path).toBe(status);
  return response.json();
}

// Reuse one login in memory. Each test still gets a fresh browser context.
test.describe.configure({ mode: "serial", timeout: 60_000 });
test.beforeAll(async ({ request }, info) => {
  test.skip(!token || info.project.name !== (process.env.E2E_SETUP_PROJECT ?? "desktop"),
    "Vyžaduje prázdnou izolovanou databázi a instalační token.");
  await post(request, "/auth/register", admin);
  await post(request, "/auth/login", admin, 200);
  personId = (await post(request, "/me/person", {
    privacyAcknowledged: true, firstName: "Testovací", lastName: "Správce", birthDate: "1990-01-01",
  })).id;
  await post(request, "/club/setup", { token }, 200);
  session = await request.storageState();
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
  squadWithPlayer = await squad("Muži");
  const player = await post(request, "/players", { personId });
  await post(request, `/team-seasons/${squadWithPlayer}/player-memberships`, {
    playerId: player.id, validFrom: clubDateKey(new Date()),
  });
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

test.beforeEach(async ({ context }) => {
  await context.addCookies(session.cookies);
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

test("přesunutí tréninku vyžaduje opravit uzávěrku a zachová rozepsané místo", async ({ page }) => {
  const event = await draft(page.request, "Přesunutý trénink", 16);
  await page.goto("/events/" + event.id);
  await page.getByRole("button", { name: "Upravit údaje akce" }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Místo", { exact: true }).fill("Malá hala");
  const deadline = editor.getByLabel("Uzávěrka dostupnosti", { exact: true });
  await deadline.fill(december + "-16T15:00");
  await editor.getByLabel("Začátek", { exact: true }).fill(december + "-16T14:00");
  const save = editor.getByRole("button", { name: "Uložit změny" });
  await save.click();
  await expect(deadline).toHaveAttribute("aria-invalid", "true");
  await deadline.fill(december + "-16T13:30");
  await save.click();
  await expect(editor).toBeHidden();
  await page.reload();
  await expect(page.getByText("Malá hala", { exact: true })).toBeVisible();
  const { event: saved } = await (await page.request.get(api + "/events/" + event.id)).json();
  expect(Date.parse(saved.schedule.startsAt)).toBe(Date.parse(december + "-16T14:00+01:00"));
  expect(Date.parse(saved.schedule.availabilityDeadline)).toBe(Date.parse(december + "-16T13:30+01:00"));
});

test("zrušený zveřejněný trénink zůstane v kalendáři bez možnosti úprav", async ({ page }) => {
  const event = await draft(page.request, "Uzavřená hala", 17);
  await post(page.request, "/events/" + event.id + "/publish", { version: event.version }, 200);
  await page.goto("/events/" + event.id);
  await page.getByRole("button", { name: "Zrušit akci" }).click();
  await page.getByRole("button", { name: "Zrušit a upozornit" }).click();
  await expect(page.getByText("Trénink · Zrušeno")).toBeVisible();
  await page.goto(calendar);
  const link = page.getByRole("link", { name: /Uzavřená hala/ });
  await expect(link).toContainText("Zrušeno");
  await link.click();
  await expect(page.getByText("Trénink · Zrušeno")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upravit údaje akce" })).toHaveCount(0);
});

test("starší karta nepřepíše název předpisu uložený ve druhé kartě", async ({ page, context }) => {
  const item = await fee(page.request, "Původní název");
  const other = await context.newPage();
  const path = "/admin/fees/" + item.id;
  for (const tab of [page, other]) {
    await tab.goto(path);
    await tab.getByRole("button", { name: "Upravit předpis" }).click();
    await expect(tab.getByLabel("Název předpisu")).toHaveValue("Původní název");
  }
  await other.getByLabel("Název předpisu").fill("Dresy juniorů");
  await other.getByRole("button", { name: "Uložit změny" }).click();
  await expect(other.getByRole("heading", { name: "Dresy juniorů" })).toBeVisible();
  await other.close();
  await page.getByLabel("Název předpisu").fill("Zastaralá úprava");
  await page.getByRole("button", { name: "Uložit změny" }).click();
  await expect(page.getByText(/Předpis se mezitím změnil/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dresy juniorů" })).toBeVisible();
});

test("po částečné platbě lze snížit předpis jen do výše uhrazené částky", async ({ page }) => {
  const item = await fee(page.request, "Příspěvek na výstroj");
  await post(page.request, "/fees/" + item.id + "/payments", {
    id: randomUUID(), amount: "70.50", assessmentVersion: item.version, paidOn: clubDateKey(new Date()),
  });
  await page.goto("/admin/fees/" + item.id);
  await page.getByRole("button", { name: "Upravit předpis" }).click();
  for (const label of ["Osoba", "Sezóna", "Měna"]) {
    await expect(page.getByLabel(label, { exact: true })).toBeDisabled();
  }
  const amount = page.getByLabel("Částka", { exact: true });
  const save = page.getByRole("button", { name: "Uložit změny" });
  await amount.fill("70,49");
  await save.click();
  await expect(page.getByText(/Předpis nemůže být nižší než platné úhrady/)).toBeVisible();
  await amount.fill("70,50");
  await save.click();
  await expect(page.getByRole("heading", { name: "Zaplaceno", exact: true })).toBeVisible();
  const detail = await (await page.request.get(api + "/fees/" + item.id)).json();
  expect(detail.assessment).toMatchObject({ amount: "70.50", paidAmount: "70.50", balance: "0.00" });
  expect(detail.payments).toHaveLength(1);
});

test("hledání předpisů bez diakritiky lze vyčistit po prázdném výsledku", async ({ page }) => {
  await fee(page.request, "Žákovské soustředění");
  await fee(page.request, "Letní kemp");
  await page.goto("/admin/fees");
  const search = page.getByRole("searchbox", { name: "Hledat v tabulce" });
  const camp = page.getByRole("link", { name: "Detail předpisu Letní kemp" });
  const junior = page.getByRole("link", { name: "Detail předpisu Žákovské soustředění" });
  await expect(camp).toBeVisible();
  await search.fill("zakovske soustredeni");
  await expect(camp).toHaveCount(0);
  await expect(junior).toBeVisible();
  await search.fill("neexistující kurz");
  await expect(junior).toHaveCount(0);
  await page.getByRole("button", { name: "Vymazat hledání" }).click();
  await expect(search).toHaveValue("");
  await expect(camp).toBeVisible();
  await expect(junior).toBeVisible();
});

async function publishTraining(request: APIRequestContext, title: string, day: number) {
  const event = await draft(request, title, day, squadWithPlayer);
  return post(request, "/events/" + event.id + "/publish", { version: event.version }, 200);
}

test("pozdější členství nemění zveřejněnou soupisku, hráče lze ručně doplnit", async ({ page }) => {
  const { event } = await publishTraining(page.request, "Otevřený trénink", 18);
  const newcomer = await post(page.request, "/players", {
    person: { firstName: "Nový", lastName: "Hráč", birthDate: "2010-03-05" },
  });
  await post(page.request, `/team-seasons/${squadWithPlayer}/player-memberships`, {
    playerId: newcomer.id, validFrom: december + "-18",
  });
  await page.goto("/events/" + event.id);
  const add = page.getByRole("button", { name: "Přidat účastníka", exact: true });
  await expect(add).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /Nový Hráč/ })).toHaveCount(0);
  await add.click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("combobox", { name: "Hráč" }).selectOption(newcomer.id);
  await panel.getByRole("button", { name: "Přidat hráče" }).click();
  await expect(panel).toBeHidden();
  await page.reload();
  await expect(page.getByRole("rowheader", { name: /Nový Hráč/ })).toBeVisible();
  const { participants } = await (await page.request.get(api + "/events/" + event.id)).json();
  expect(participants).toHaveLength(2);
  expect(participants).toContainEqual(expect.objectContaining({ playerId: newcomer.id, teamSeasonId: squadWithPlayer }));
});

test("změna dostupnosti před tréninkem nepřepíše skutečnou docházku", async ({ page }) => {
  const { event } = await publishTraining(page.request, "Příprava na turnaj", 12);
  await page.goto("/events/" + event.id);
  const reply = page.getByRole("region", { name: "Vaše dostupnost" });
  for (const choice of ["Přijdu", "Omlouvám se"]) {
    await reply.getByRole("radio", { name: choice }).check();
    await reply.getByRole("button", { name: "Uložit odpověď" }).click();
    await expect(page.getByText("Dostupnost uložena.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(reply.getByRole("radio", { name: choice })).toBeChecked();
  }
  const { participants } = await (await page.request.get(api + "/events/" + event.id)).json();
  expect(participants).toMatchObject([{ availability: "UNAVAILABLE", attendance: null, played: null }]);
});

test("hromadné smazání zachová oznámení doručené během lhůty pro vrácení", async ({ page }) => {
  await publishTraining(page.request, "Starší pozvánka", 10);
  await page.goto("/notifications");
  const old = page.getByRole("link", { name: "Starší pozvánka" });
  await expect(old).toBeVisible();
  const deleted = page.waitForResponse(response =>
    response.url().includes("/notifications/delete-all?") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Smazat vše" }).click();
  await expect(page.getByRole("button", { name: "Vrátit zpět vše" })).toBeVisible();
  await publishTraining(page.request, "Nová pozvánka", 11);
  expect((await deleted).ok()).toBe(true);
  await page.reload();
  await expect(page.getByRole("link", { name: "Nová pozvánka" })).toBeVisible();
  await expect(old).toHaveCount(0);
});

test("prodloužení uplynulé uzávěrky znovu zpřístupní odpověď hráče", async ({ page }) => {
  const { event } = await post(page.request, "/events", {
    seasonId, type: "TRAINING", teamSeasonIds: [squadWithPlayer],
    schedule: { title: "Dodatečné přihlášení", startsAt: december + "-13T16:00:00+01:00",
      endsAt: december + "-13T18:00:00+01:00", availabilityDeadline: new Date(Date.now() - 3600000).toISOString() },
  });
  await post(page.request, "/events/" + event.id + "/publish", { version: event.version }, 200);
  await page.goto("/events/" + event.id);
  const edit = page.getByRole("button", { name: "Upravit údaje akce" });
  await expect(edit).toBeVisible();
  const reply = page.getByRole("region", { name: "Vaše dostupnost" });
  await expect(reply).toHaveCount(0);
  await edit.click();
  await page.getByLabel("Uzávěrka dostupnosti", { exact: true }).fill(december + "-12T18:00");
  await page.getByRole("button", { name: "Uložit změny" }).click();
  await expect(reply.getByRole("radio", { name: "Přijdu" })).toBeEnabled();
  await page.reload();
  await expect(reply.getByRole("radio", { name: "Přijdu" })).toBeEnabled();
});

test("neexistující čas při jarní změně nelze uložit, opravený čas se zobrazí v Praze", async ({ page }) => {
  const event = await draft(page.request, "Ranní odjezd", 20);
  const marchEnd = new Date(Date.UTC(year, 2, 31));
  const sunday = year + "-03-" + (31 - marchEnd.getUTCDay());
  await page.goto("/events/" + event.id);
  await page.getByRole("button", { name: "Upravit údaje akce" }).click();
  const editor = page.getByRole("dialog");
  const start = editor.getByLabel("Začátek", { exact: true });
  await start.fill(sunday + "T02:30");
  await editor.getByLabel("Konec", { exact: true }).fill(sunday + "T05:30");
  const save = editor.getByRole("button", { name: "Uložit změny" });
  await save.click();
  await expect(page.getByText(/Vyberte jednoznačný čas mimo přechod/)).toBeVisible();
  await start.fill(sunday + "T03:30");
  await save.click();
  await expect(editor).toBeHidden();
  const { event: saved } = await (await page.request.get(api + "/events/" + event.id)).json();
  expect(Date.parse(saved.schedule.startsAt)).toBe(Date.parse(sunday + "T01:30Z"));
  await page.reload();
  await page.getByRole("button", { name: "Upravit údaje akce" }).click();
  await expect(start).toHaveValue(sunday + "T03:30");
});

test("označení všech oznámení jako přečtených zachová odkazy na obě akce", async ({ page }) => {
  const first = await publishTraining(page.request, "Ranní rozcvička", 21);
  const second = await publishTraining(page.request, "Večerní příprava", 22);
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Označit vše jako přečtené" }).click();
  const empty = page.getByText("Nepřečtená oznámení: 0", { exact: true });
  await expect(empty).toBeVisible();
  await page.reload();
  await expect(empty).toBeVisible();
  for (const { event } of [first, second]) {
    const link = page.getByRole("link", { name: event.schedule.title });
    await expect(link).toHaveAttribute("href", "/events/" + event.id);
  }
  await expect(page.getByRole("button", { name: "Označit jako přečtené" })).toHaveCount(0);
});
