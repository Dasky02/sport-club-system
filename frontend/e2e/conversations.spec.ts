import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { clubDateKey } from "../src/components/events/clubTime";

const api = process.env.E2E_API_URL ?? "http://localhost:8080/api";

test("P8: trenér a hráč komunikují, později přidaný rodič vidí jen nové zprávy a může odejít i v archivu", async ({ page, browser }, testInfo) => {
  test.setTimeout(100_000);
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

  async function signInAs(credentials: { username: string; password: string }) {
    // Stop inbox polling before changing the session shared with page.request.
    await page.goto("about:blank");
    await mutate("/auth/logout", {}, 200);
    await mutate("/auth/login", credentials, 200);
  }

  function credentials(label: string) {
    return { username: `${label}-${randomUUID().slice(0, 8)}`, password: randomUUID() };
  }

  const admin = credentials("spravce");
  await mutate("/auth/register", admin);
  await mutate("/auth/login", admin, 200);
  await mutate("/me/person", { privacyAcknowledged: true, firstName: "Testovací", lastName: "Správce" });
  await mutate("/club/setup", { token }, 200);
  const sport = await mutate("/sports", { code: "FOOTBALL", name: "Fotbal" });
  const now = Date.now();
  const start = clubDateKey(new Date(now - 86_400_000));
  const season = await mutate("/seasons", {
    name: "Sezóna komunikace", startsOn: start, endsOn: clubDateKey(new Date(now + 7 * 86_400_000)),
  });
  const clubTeam = await mutate("/teams", { sportId: sport.id, name: "Tým pro zprávy", isClubTeam: true });
  const team = await mutate("/team-seasons", { teamId: clubTeam.id, seasonId: season.id, displayName: "Tým pro zprávy" });
  const coach = await mutate("/persons", { firstName: "Testovací", lastName: "Trenér" });
  const coachLogin = credentials("trener");
  const coachUser = await mutate("/admin/users", { ...coachLogin, personId: coach.id, accountType: "STANDARD" });
  await mutate(`/team-seasons/${team.id}/coach-memberships`, { coachUserId: coachUser.id, validFrom: start });
  const player = await mutate("/players", { person: { firstName: "Testovací", lastName: "Hráč", birthDate: "2010-01-01" } });
  await mutate(`/team-seasons/${team.id}/player-memberships`, { playerId: player.id, validFrom: start });
  const parent = await mutate("/persons", { firstName: "Testovací", lastName: "Rodič" });
  const parentLogin = credentials("rodic");
  await mutate("/admin/users", { ...parentLogin, personId: parent.id, accountType: "STANDARD" });
  await mutate(`/players/${player.id}/guardians/${parent.id}`, { reason: "Testovací vazba" }, 200, "PUT");
  const childLogin = credentials("dite");
  const child = await mutate("/admin/users", { ...childLogin, personId: player.personId, accountType: "CHILD" });
  await mutate(`/admin/users/${child.id}/activate`, { reason: "Testovací aktivace" }, 200);

  await signInAs(coachLogin);
  await page.goto("/messages");
  await page.getByRole("button", { name: "Nová konverzace" }).click();
  await page.getByLabel("Sezónní tým").selectOption(team.id);
  await page.getByLabel("Název konverzace").fill("Domluva k tréninku");
  await page.getByRole("checkbox", { name: "Testovací Hráč" }).check();
  await page.getByRole("button", { name: "Založit konverzaci" }).click();
  await expect(page.getByRole("heading", { name: "Domluva k tréninku" })).toBeVisible();
  const detail = new URL(page.url()).pathname;
  const conversationId = detail.split("/").at(-1);
  const history = page.getByRole("region", { name: "Historie zpráv" });
  const receiver = await browser.newPage({ viewport: page.viewportSize() });
  const receiverCsrf = await (await receiver.request.get(api + "/auth/csrf")).json();
  const login = await receiver.request.post(api + "/auth/login", {
    data: childLogin, headers: { [receiverCsrf.headerName]: receiverCsrf.token },
  });
  expect(login.status()).toBe(200);
  await receiver.goto(new URL("/messages", page.url()).href);
  await expect(receiver.getByRole("link", { name: "Domluva k tréninku", exact: true })).toBeVisible();
  await page.getByLabel("Nová zpráva").fill("Původní zpráva trenéra");
  await page.getByLabel("Nová zpráva").press("Enter");
  await expect(history.getByText("Původní zpráva trenéra")).toBeVisible();
  await expect(history.getByRole("listitem").first()).toHaveAttribute("data-own", "true");
  const unread = receiver.getByRole("link", { name: "Domluva k tréninku, nepřečteno 1" });
  await expect(unread).toBeVisible({ timeout: 20_000 });
  const menu = receiver.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  const badge = receiver.locator('a[href="/messages"] .unread-badge');
  await expect(badge).toHaveText("1");
  await expect(badge).toHaveAccessibleName("Nepřečteno 1");
  if (await menu.isVisible()) await menu.click();
  await unread.click();
  await expect(receiver.getByText("Původní zpráva trenéra")).toBeVisible();
  await expect(badge).toHaveCount(0);
  await expect.poll(async () => (await (await receiver.request.get(api + "/conversations/unread-count")).json()).count).toBe(0);
  await receiver.close();
  await page.getByRole("button", { name: "Účastníci konverzace" }).click();
  await page.getByRole("button", { name: "Přidat účastníka" }).click();
  await page.getByRole("button", { name: "Přidat Testovací Rodič" }).click();
  await expect(page.getByRole("button", { name: "Odebrat Testovací Rodič" })).toBeVisible();

  await signInAs(childLogin);
  await page.goto(detail);
  await expect(history.getByText("Původní zpráva trenéra")).toBeVisible();
  await page.getByLabel("Nová zpráva").fill("Odpověď hráče");
  await page.getByRole("button", { name: "Odeslat zprávu" }).click();
  await expect(history.getByText("Odpověď hráče")).toBeVisible();

  await signInAs(parentLogin);
  await page.goto("/messages");
  await page.getByRole("searchbox", { name: "Hledat konverzace" }).fill("treninku");
  await page.getByRole("link", { name: "Domluva k tréninku" }).click();
  await expect(history.getByText("Odpověď hráče")).toBeVisible();
  await expect(history.getByText("Původní zpráva trenéra")).toHaveCount(0);
  await page.getByLabel("Nová zpráva").fill("Odpověď rodiče");
  await page.getByRole("button", { name: "Odeslat zprávu" }).click();
  await expect(history.getByRole("listitem")).toHaveCount(2);
  await expect(history.getByRole("listitem").nth(0)).toContainText("Odpověď hráče");
  await expect(history.getByRole("listitem").nth(1)).toContainText("Odpověď rodiče");
  await expect(history.getByRole("listitem").nth(0)).toHaveAttribute("data-own", "false");
  await expect(history.getByRole("listitem").nth(1)).toHaveAttribute("data-own", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  for (let index = 1; index <= 20; index++) {
    await mutate(`/conversations/${conversationId}/messages`, { id: randomUUID(), body: `Zpráva ${index}` });
  }
  await page.getByRole("button", { name: "Obnovit zprávy" }).click();
  await expect(history.getByText("Zpráva 20", { exact: true })).toBeVisible();
  await expect(history.getByRole("listitem")).toHaveCount(22);
  // Start with just the most recent page to exercise the history cursor.
  await page.reload();
  await expect(history.getByRole("listitem")).toHaveCount(20);
  await history.evaluate((element) => { element.scrollTop = 0; });
  const firstVisible = history.getByText("Zpráva 1", { exact: true });
  const previousTop = await firstVisible.evaluate((element) => element.getBoundingClientRect().top);
  await history.getByRole("button", { name: "Načíst starší zprávy" }).click();
  await expect(history.getByRole("listitem")).toHaveCount(22);
  await expect(history.getByRole("listitem").first()).toContainText("Odpověď hráče");
  await expect(history.getByRole("listitem").last()).toContainText("Zpráva 20");
  await expect.poll(async () => Math.abs(
    await firstVisible.evaluate((element) => element.getBoundingClientRect().top) - previousTop,
  )).toBeLessThan(2);
  await history.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await mutate(`/conversations/${conversationId}/messages`, { id: randomUUID(), body: "Zpráva po návratu dolů" });
  await expect(history.getByText("Zpráva po návratu dolů")).toBeVisible({ timeout: 20_000 });
  await expect(history.getByRole("listitem")).toHaveCount(23);
  if ((page.viewportSize()?.width ?? 0) <= 760) {
    await expect(page.getByRole("complementary", { name: "Seznam konverzací" })).toBeHidden();
    await page.getByRole("link", { name: "Zpět na zprávy" }).click();
    await page.getByRole("link", { name: "Domluva k tréninku" }).click();
  } else {
    await expect(page.getByRole("link", { name: "Domluva k tréninku" })).toHaveAttribute("aria-current", "page");
  }

  await signInAs(admin);
  expect((await page.request.get(`${api}/conversations/${conversationId}/messages`)).status()).toBe(404);
  await mutate(`/seasons/${season.id}/archive`, {}, 200);
  await signInAs(parentLogin);
  await page.goto(detail);
  await expect(page.getByText("Zprávy můžete jen číst.")).toBeVisible();
  await expect(history.getByText("Zpráva 20", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Odeslat zprávu" })).toHaveCount(0);
  await page.getByRole("button", { name: "Účastníci konverzace" }).click();
  await page.getByRole("button", { name: "Opustit konverzaci" }).click();
  await page.getByRole("button", { name: "Potvrdit odchod" }).click();
  await expect(page).toHaveURL(/\/messages$/);
  await expect(page.getByText("Zatím nemáte žádné dostupné konverzace.")).toBeVisible();
  expect((await page.request.get(`${api}/conversations/${conversationId}`)).status()).toBe(404);
});
