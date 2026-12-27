import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const api = process.env.E2E_API_URL ?? "http://localhost:8080/api";
test.use({ trace: "off" });

test("HTTPS chrání přihlášený obsah, profil, přepnutí účtu a vypršení relace", async ({ page, context }, testInfo) => {
  test.setTimeout(210_000);
  test.skip(process.env.E2E_SECURITY_HTTPS !== "true" || testInfo.project.name !== "desktop",
    "Vyžaduje izolované HTTPS nasazení s minutovým limitem relace.");

  async function register(username: string, password: string) {
    const csrf = await (await page.request.get(`${api}/auth/csrf`)).json();
    const response = await page.request.post(`${api}/auth/register`, {
      headers: { [csrf.headerName]: csrf.token }, data: { username, password },
    });
    expect(response.status()).toBe(201);
  }

  async function login(username: string, password: string) {
    await page.goto("/login?next=/login");
    await page.getByLabel("Uživatelské jméno").fill(username);
    await page.getByLabel("Heslo", { exact: true }).fill(password);
    const csrf = page.waitForResponse((response) => response.url().endsWith("/auth/csrf"));
    const login = page.waitForResponse((response) => response.url().endsWith("/auth/login"));
    await page.getByRole("button", { name: "Přihlásit se", exact: true }).click();
    const [csrfResponse, loginResponse] = await Promise.all([csrf, login]);
    expect(loginResponse.ok()).toBe(true);
    const token = (await csrfResponse.json()).token;
    expect(await loginResponse.request().headerValue("x-csrf-token") === token).toBe(true);
    await expect(page).toHaveURL(/\/dashboard$/);
    return token;
  }

  async function completeProfile(firstName: string, lastName: string) {
    await page.goto("/profile");
    await expect(page.getByRole("navigation", { name: "Účet" }).getByRole("button", { name: "Odhlásit se" })).toBeVisible();
    await page.getByLabel("Jméno", { exact: true }).fill(firstName);
    await page.getByLabel("Příjmení", { exact: true }).fill(lastName);
    await page.getByLabel("E-mail (nepovinný)", { exact: true }).fill("member@example.test");
    const csrf = page.waitForResponse((response) => response.url().endsWith("/auth/csrf"));
    const save = page.waitForResponse((response) => response.url().endsWith("/me/person") && response.request().method() === "POST");
    await page.getByRole("checkbox", { name: /Souhlasím se zpracováním/ }).check();
    await page.getByRole("button", { name: "Uložit osobní údaje" }).click();
    const [csrfResponse, saveResponse] = await Promise.all([csrf, save]);
    expect(saveResponse.status()).toBe(201);
    const token = (await csrfResponse.json()).token;
    expect(await saveResponse.request().headerValue("x-csrf-token") === token).toBe(true);
    await expect(page.getByRole("heading", { name: `${firstName} ${lastName}` })).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Stáhnout údaje profilu (JSON)" }).click();
    const file = await download;
    expect(JSON.parse(await readFile(await file.path(), "utf8"))).toEqual({
      firstName, lastName, birthDate: null, email: "member@example.test", phone: null,
    });
    await file.delete();
    return token;
  }

  const publicPage = await page.goto("/help");
  expect(publicPage?.ok()).toBe(true);
  await expect(page.getByRole("navigation", { name: "Hlavní navigace" }).getByRole("link", { name: "Nápověda" })).toBeVisible();
  const contents = page.getByRole("navigation", { name: "Obsah nápovědy" });
  await expect(contents.getByRole("link", { name: "Administrátor" })).toHaveCount(0);
  await contents.getByRole("link", { name: "Registrace a přihlášení" }).click();
  await expect(page).toHaveURL(/\/help\/prihlaseni$/);
  await expect(page.getByRole("article", { name: "Registrace a přihlášení" })).toBeVisible();

  const password = randomUUID();
  const firstUser = `first-${randomUUID().slice(0, 8)}`;
  const secondUser = `second-${randomUUID().slice(0, 8)}`;
  await register(firstUser, password);
  const loginToken = await login(firstUser, password);
  const label = "Test <klub-test>";
  const profileToken = await completeProfile(label, "Člen");
  expect(profileToken !== loginToken).toBe(true);
  await expect(page.locator("klub-test")).toHaveCount(0);

  const profileDocument = await page.request.get("/profile");
  expect(profileDocument.headers()["cache-control"]).toContain("no-store");
  expect(profileDocument.headers()["x-frame-options"]).toBe("DENY");
  expect(profileDocument.headers()["x-content-type-options"]).toBe("nosniff");
  expect(profileDocument.headers()["strict-transport-security"]).toContain("max-age=");
  const csp = profileDocument.headers()["content-security-policy"];
  const scriptPolicy = csp.split(";").find((rule) => rule.trimStart().startsWith("script-src"));
  expect(scriptPolicy).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  expect(scriptPolicy).not.toContain("'unsafe-inline'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(await profileDocument.text()).not.toContain("klub-test");
  const secondDocument = await page.request.get("/profile");
  expect(secondDocument.headers()["content-security-policy"]).not.toBe(csp);
  const protectedResponse = await page.request.get(`${api}/me/person`);
  expect(protectedResponse.headers()["cache-control"]).toContain("no-store");
  const sessionCookie = (await context.cookies()).find(({ name }) => name === "JSESSIONID");
  expect(sessionCookie?.secure && sessionCookie.httpOnly).toBe(true);

  const otherTab = await context.newPage();
  await otherTab.goto("/profile");
  await otherTab.getByRole("navigation", { name: "Účet" }).getByRole("button", { name: "Odhlásit se" }).click();
  const signIn = (tab: Page) => tab.getByRole("heading", { name: "Pro přístup se přihlaste." });
  await expect(otherTab).toHaveURL(/\/login$/);
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByText(label, { exact: false })).toHaveCount(0);
  await otherTab.close();
  expect((await page.request.get(`${api}/me/person`)).status()).toBe(401);

  await register(secondUser, password);
  await login(secondUser, password);
  await completeProfile("Jiný", "Člen");
  await expect(page.getByText(label, { exact: false })).toHaveCount(0);
  await page.goto("/admin/accounts");
  await expect(page.getByRole("heading", { name: "Na tuto stránku nemáte přístup." })).toBeVisible();
  expect((await page.request.get(`${api}/admin/users`)).status()).toBe(403);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Jiný Člen" })).toBeVisible();
  // Navigation polls for up to 45 seconds after the last activity.
  const until = Date.now() + 110_000;
  await expect.poll(Date.now, { timeout: 117_000, intervals: [1000] }).toBeGreaterThan(until);
  const expiry = page.waitForResponse((response) => response.url().includes("/api/") && response.status() === 401);
  await page.getByRole("navigation", { name: "Hlavní navigace" }).getByRole("link", { name: "Kalendář" }).click();
  await expiry;
  await expect(signIn(page)).toBeVisible();
  await page.goBack();
  await expect(signIn(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jiný Člen" })).toHaveCount(0);
});
