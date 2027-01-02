import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const appVersion = readFileSync(new URL("../../VERSION", import.meta.url), "utf8").trim();
const apiUrl = process.env.E2E_API_URL ?? "http://localhost:8080/api";

test("host otevře zásady z patičky a přejde na postup podání žádosti", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("link", { name: "Jak zpracováváme osobní údaje" })).toHaveCount(0);
  await page.getByRole("contentinfo").getByRole("link", { name: "Ochrana osobních údajů" }).click();
  await expect(page).toHaveURL(/\/privacy-policy$/);
  await page.getByText("Obsah zásad", { exact: true }).click();
  const contents = page.getByRole("navigation", { name: "Obsah zásad" });
  await contents.getByRole("link", { name: /Jak podat žádost/ }).click();
  await expect(page.getByRole("heading", { name: /Jak podat žádost/ })).toBeInViewport();
  await expect(page.getByRole("link", { name: /Jak podat stížnost/ })).toHaveAttribute("href", /^https:\/\/uoou\.gov\.cz\//);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("přihlašovací formuláře bez JavaScriptu neodesílají hesla a přihlášení má odkaz na obnovu", async ({ browser, baseURL, page }) => {
  const anonymous = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const staticPage = await anonymous.newPage();
    for (const route of ["/login", "/register"]) {
      await staticPage.goto(route);
      await expect(staticPage.locator("form")).toHaveAttribute("method", "post");
      await expect(staticPage.getByLabel("Heslo", { exact: true })).toBeDisabled();
      await expect(staticPage.locator("button[type=submit]")).toBeDisabled();
    }
  } finally { await anonymous.close(); }
  await page.goto("/login");
  await page.getByRole("link", { name: "Zapomněli jste heslo?" }).click();
  await expect(page).toHaveURL(/\/help\/obnova-hesla$/);
  await expect(page.getByRole("article", { name: "Zapomenuté heslo" })).toContainText("Kontaktujte správce klubu");
});

test("reálné API, registrace, login, session refresh a logout", async ({ page }, testInfo) => {
  const username = "e2e-" + randomUUID();
  const password = "E2e-test-password-2026";
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Klubový portál" })).toBeVisible();
  await expect(page.locator('.welcome-photo img[aria-hidden="false"]')).toHaveJSProperty("complete", true);
  expect(await (await page.request.get(apiUrl + "/info/version")).json()).toMatchObject({ version: appVersion });
  await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Pro přístup se přihlaste." })).toBeVisible();
  await page.goto("/register");
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill(password);
  await page.getByLabel("Heslo znovu").fill(password);
  await page.getByRole("button", { name: "Vytvořit účet" }).click();
  await expect(page.getByRole("heading", { name: "Účet je připravený." })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("doplňte osobní údaje");
  await page.getByRole("link", { name: "Přejít k přihlášení" }).click();
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill("incorrect-password");
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Přihlášení se nezdařilo" })).toBeVisible();
  const anonymousId = (await page.context().cookies(apiUrl)).find(cookie => cookie.name === "JSESSIONID")?.value;
  await page.getByLabel("Heslo", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Přehled", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Doplnit osobní údaje" })).toHaveAttribute("href", "/profile");
  const cookie = (await page.context().cookies(apiUrl)).find(item => item.name === "JSESSIONID");
  expect(cookie?.value).toBeTruthy();
  expect(cookie?.value).not.toBe(anonymousId);
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.path).toBe("/api");
  expect(cookie?.secure).toBe(apiUrl.startsWith("https://"));
  const me = await page.request.get(apiUrl + "/auth/me");
  expect(me.status()).toBe(200);
  expect(await me.json()).toMatchObject({ username, role: "USER" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Přehled", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Doplnit osobní údaje" })).toHaveAttribute("href", "/profile");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("dashboard.png"), fullPage: true });
  await page.goto("/help");
  const contents = page.getByRole("navigation", { name: "Obsah nápovědy" });
  const pendingHelp = contents.getByRole("link", { name: /Dokončení profilu/ });
  await expect(pendingHelp).toHaveAttribute("href", "/help/profil");
  await page.getByRole("button", { name: "Odhlásit se" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/help");
  await expect(contents.getByRole("link", { name: "Registrace a přihlášení" })).toHaveAttribute("href", "/help/prihlaseni");
  await expect(pendingHelp).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Pro přístup se přihlaste." })).toBeVisible();
  expect((await page.context().cookies(apiUrl)).find(item => item.name === "JSESSIONID")).toBeUndefined();
  expect((await page.request.get(apiUrl + "/auth/me")).status()).toBe(401);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pro přístup se přihlaste." })).toBeVisible();

  await page.goto("/profile");
  await page.getByRole("main").getByRole("link", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Fprofile$/);
  await page.getByLabel("Uživatelské jméno").fill(username);
  await page.getByLabel("Heslo", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Přihlásit se" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { name: "Vaše osobní údaje" })).toBeVisible();
});

test("výpadek API má odlišný stav od nepřihlášené session", async ({ page }) => {
  await page.route(apiUrl + "/**", route => route.abort("failed"));
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Session se nepodařilo ověřit." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pro přístup se přihlaste." })).not.toBeVisible();
  await page.unroute(apiUrl + "/**");
  await page.getByRole("button", { name: "Zkusit znovu" }).click();
  await expect(page.getByRole("heading", { name: "Pro přístup se přihlaste." })).toBeVisible();
});

test("galerie respektuje omezení pohybu a dovoluje ruční výběr", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await expect(page.getByRole("button", { name: "Spustit střídání funkcí" })).toBeVisible();
  const gallery = page.locator(".welcome");
  await expect(gallery.getByRole("button", { name: "Spustit střídání fotek" })).toBeVisible();
  await gallery.getByRole("button", { name: "Basketbalový míč v hale" }).click();
  await expect(gallery.getByRole("img", { name: "Basketbalový míč v hale" })).toBeVisible();
  await expect(gallery.getByRole("button", { name: "Spustit střídání fotek" })).toBeVisible();
});

test("zvýraznění vyhledávání v nápovědě se vejde do posuvného panelu", async ({ page }) => {
  await page.goto("/help/prihlaseni");
  const search = page.getByRole("searchbox", { name: "Hledat v nápovědě" });
  await search.click();
  await expect(search).toBeFocused();
  const fits = await search.evaluate(input => {
    const panel = input.closest("nav")!;
    const style = getComputedStyle(input);
    const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const rect = input.getBoundingClientRect();
    const left = panel.getBoundingClientRect().left + panel.clientLeft;
    return ring > 0 && (getComputedStyle(panel).overflowX === "visible" ||
      (rect.left - ring >= left && rect.right + ring <= left + panel.clientWidth + 0.5));
  });
  expect(fits).toBe(true);
});

test("funkce portálu lze přepnout a zvětšit bez přihlášení", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Prozkoumat funkce" }).click();
  const tour = page.locator("#funkce");
  await tour.getByRole("button", { name: "Docházka", exact: true }).click();
  await tour.getByRole("button", { name: "Zvětšit ukázku: Docházka" }).click();
  const dialog = tour.getByRole("dialog");
  const image = dialog.getByRole("img");
  await expect(image).toHaveAttribute("src", "/tour/attendance.webp");
  await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("ukázky funkcí reagují na šipky a přejetí prstem", async ({ page }) => {
  await page.goto("/");
  const tour = page.locator("#funkce");
  await tour.getByRole("button", { name: "Pozastavit střídání funkcí" }).click();
  const next = tour.getByRole("button", { name: "Další ukázka" });
  await next.click();
  const active = tour.locator('figure img[aria-hidden="false"]');
  await expect(active).toHaveAttribute("src", "/tour/teams.webp");
  await next.press("ArrowLeft");
  await expect(active).toHaveAttribute("src", "/tour/calendar.webp");
  await tour.locator("figure").dispatchEvent("touchstart", { touches: [{ identifier: 1, clientX: 250, clientY: 200 }] });
  await tour.locator("figure").dispatchEvent("touchend", { changedTouches: [{ identifier: 1, clientX: 80, clientY: 205 }] });
  await expect(active).toHaveAttribute("src", "/tour/teams.webp");
  await expect.poll(() => tour.locator("figure img").evaluateAll(images =>
    images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
});

test("prohlídka plynule sjede a střídá funkce po deseti sekundách", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  const tour = page.locator("#funkce");
  const pause = tour.getByRole("button", { name: "Pozastavit střídání funkcí" });
  await expect(pause).toBeAttached();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");
  await page.getByRole("link", { name: "Prozkoumat funkce" }).click();
  await expect(tour).toBeInViewport({ ratio: 0.5 });
  await expect(page).toHaveURL(/#funkce$/);
  const preview = tour.locator('figure img[aria-hidden="false"]');
  await expect(preview).toHaveAttribute("src", "/tour/calendar.webp");
  await page.clock.fastForward(10_000);
  await expect(preview).toHaveAttribute("src", "/tour/teams.webp");
  await expect(preview).toHaveCSS("transition-property", "transform, opacity");
  await expect(preview).toHaveCSS("opacity", "1");
  await expect(tour.locator('figure img[src="/tour/calendar.webp"]')).toHaveCSS("opacity", "0");
  await tour.getByRole("button", { name: "Zvětšit ukázku: Týmy a soupisky" }).click();
  await page.clock.fastForward(11_000);
  await expect(tour.getByRole("dialog", { name: "Týmy a soupisky" })).toBeVisible();
  await page.keyboard.press("Escape");
  await pause.click();
  await page.clock.fastForward(11_000);
  await expect(preview).toHaveAttribute("src", "/tour/teams.webp");
  await tour.getByRole("button", { name: "Spustit střídání funkcí" }).click();
  await page.clock.fastForward(10_000);
  await expect(preview).toHaveAttribute("src", "/tour/family.webp");
});
