import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { setTimeout as delay } from "node:timers/promises";
import { devices, expect, test, type BrowserContext } from "@playwright/test";
import { db } from "../../lib/server/db";
import { baseURL, origin, password, testClientIp } from "./helpers/pilot-fixtures";

const created = new Set<string>();

async function signIn(context: BrowserContext, name: string) {
  const id = randomUUID();
  const email = `${id}@dashboard-test.invalid`;
  await db().user.create({
    data: {
      id,
      name,
      email,
      emailVerified: true,
      role: "farmer",
      accounts: {
        create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) },
      },
    },
  });
  created.add(id);
  const response = await context.request.post("/api/auth/sign-in/email", {
    headers: { ...origin, "x-forwarded-for": testClientIp(id) },
    data: { email, password },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

test.afterAll(async () => {
  if (created.size) await db().user.deleteMany({ where: { id: { in: [...created] } } });
  await db().$disconnect();
});

test("the landing shows the hero poster without autoplay when reduced motion is preferred", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const hero = page.getByRole("region", { name: "Video pembuka VECTOR" });
  await expect(hero.getByRole("button", { name: "Putar video" })).toBeVisible();
  const video = hero.locator("video");
  await expect(video).toHaveAttribute("poster", "/hero-vector.webp");
  await expect(video).not.toHaveAttribute("src", /.+/);
  await expect(video.locator("..")).toHaveCSS("transform", "none");
  const introTitle = page.getByRole("heading", { name: "Dari laporan petani ke peta bersama." });
  await expect(introTitle).not.toBeInViewport();
  await hero.getByRole("link", { name: "Gulir ke pengantar VECTOR" }).click();
  await expect(introTitle).toBeInViewport();
  await expect(page.getByRole("img", { name: "Ilustrasi tangan petani memeriksa daun padi" })).toHaveAttribute(
    "src",
    "/padi-pengamatan.webp",
  );
  await expect(page.getByText("Cuplikan pertama oleh", { exact: false })).toHaveCount(0);
});

test("the radar showcase expands in stages and releases into normal scroll", async ({ page }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.goto("about:blank");
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/#radar-karawang");
    const radar = page.getByRole("region", { name: "Radar Karawang", exact: true });
    await expect(radar).toHaveAttribute("data-radar-motion", "", { timeout: 10_000 });
    await page.evaluate(() => document.fonts.ready);

    const sample = (progress: number, offset = 0) =>
      radar.evaluate(
        async (section, { progress, offset }) => {
          if (!(section instanceof HTMLElement)) throw new Error("Radar showcase section must be an HTML element.");
          const stage = section.querySelector<HTMLElement>("[data-radar-stage]")!;
          const map = section.querySelector<HTMLElement>("[data-radar-map]")!;
          const platform = section.querySelector<HTMLElement>("[data-radar-platform]")!;
          const start =
            section.getBoundingClientRect().top + window.scrollY - Number.parseFloat(getComputedStyle(stage).top);
          const distance = section.offsetHeight - stage.offsetHeight;
          window.scrollTo({ top: start + distance * progress + offset, behavior: "instant" });
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
          const bounds = map.getBoundingClientRect();
          const platformBounds = platform.getBoundingClientRect();
          const opacity = (selector: string) =>
            Array.from(section.querySelectorAll(selector), (element) => Number(getComputedStyle(element).opacity));
          return {
            x: bounds.left + bounds.width / 2,
            y: bounds.y,
            width: bounds.width,
            centerGap: Math.abs(platformBounds.left + platformBounds.width / 2 - (bounds.left + bounds.width / 2)),
            underMap: platformBounds.top > bounds.top + bounds.height * 0.55,
            cards: opacity("[data-radar-card]"),
            markers: opacity("[data-radar-marker]"),
            scan: opacity("[data-radar-scan]")[0],
            scroll: window.scrollY,
            pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
          };
        },
        { progress, offset },
      );

    const opening = await sample(0);
    await expect(radar.getByRole("heading", { name: "Radar Karawang", exact: true })).toBeInViewport();
    await expect(radar.getByRole("tablist")).toHaveCount(0);
    await expect(
      radar.getByRole("img", { name: "Ilustrasi batas 30 kecamatan di Kabupaten Karawang" }),
    ).toBeInViewport();
    await expect(radar.getByText("Ilustrasi wilayah · bukan data temuan terkini")).toBeVisible();
    await expect(radar.getByRole("link", { name: "Buka Radar", exact: true })).toHaveAttribute("href", "/radar");
    await expect(radar.getByRole("link", { name: "Catat temuan" })).toHaveAttribute("href", "/radar/reports?dialog=create");
    await expect(radar.getByRole("link", { name: "Petugas penyuluh? Buka dasbor PPL" })).toHaveAttribute(
      "href",
      "/ppl",
    );
    expect(opening.cards).toEqual([0, 0, 0]);
    expect(opening.markers).toEqual([0, 0, 0]);
    expect(opening.scan).toBeGreaterThan(0);

    const scanning = await sample(0.307);
    expect(scanning.width).toBeGreaterThan(opening.width);
    expect(scanning.centerGap).toBeLessThan(20);
    expect(scanning.underMap).toBe(true);
    expect(scanning.scan).toBeGreaterThan(opening.scan);
    expect(scanning.markers[0]).toBeGreaterThan(scanning.markers[1]);
    expect(scanning.markers[1]).toBeGreaterThan(scanning.markers[2]);

    const reveal = await sample(0.48);
    expect(reveal.cards[0]).toBeGreaterThan(reveal.cards[1]);
    expect(reveal.cards[1]).toBeGreaterThan(reveal.cards[2]);
    const composition = await sample(0.64);
    expect(composition.width).toBeGreaterThan(opening.width * 1.2);
    if (viewport.width >= 760) expect(opening.x - composition.x).toBeGreaterThan(100);
    expect(Math.abs(composition.x - viewport.width / 2)).toBeLessThan(20);
    expect(composition.cards).toEqual([1, 1, 1]);

    expect(await page.evaluate(() => window.scrollY)).toBe(composition.scroll);

    const ending = await sample(1);
    expect(ending.cards).toEqual([1, 1, 1]);
    expect(ending.pageOverflow).toBe(0);
    await expect(radar.getByRole("link", { name: "Petugas penyuluh? Buka dasbor PPL" })).toBeInViewport();

    const released = await sample(1, 12);
    expect(Math.abs(released.y - ending.y + released.scroll - ending.scroll)).toBeLessThan(2);
    expect((await sample(0)).cards).toEqual([0, 0, 0]);
    await radar.getByRole("link", { name: "Catat temuan" }).click();
    await expect(page).toHaveURL(
      (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar/reports?dialog=create",
    );
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#radar-karawang");
  const radar = page.getByRole("region", { name: "Radar Karawang", exact: true });
  await expect(radar).not.toHaveAttribute("data-radar-motion");
  await expect(radar.getByRole("heading", { name: "Cuaca wilayah" })).toBeVisible();
  await expect(radar.getByRole("heading", { name: "Radar Karawang" })).toBeVisible();
});

test("Catat temuan opens the report composer after a demo farmer signs in", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#radar-karawang");
  await page.getByRole("link", { name: "Catat temuan", exact: true }).click();
  await page.getByLabel("Nomor WhatsApp atau email").fill("petani@gmail.com");
  await page.getByLabel(/^Kata sandi/).fill("password");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Buat laporan", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/radar\/reports\?dialog=create$/);
  await page.reload();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Tutup dialog", exact: true }).click();
  await expect(page).toHaveURL(/\/radar\/reports$/);
  await expect(dialog).toBeHidden();
  await page.goto("/radar/reports?status=pending#buat-laporan");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/radar\/reports\?status=pending&dialog=create$/);
});

test("the organic transition follows scrolling continuously on desktop and mobile", async ({ page }) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const hero = page.getByRole("region", { name: "Video pembuka VECTOR" });
    await expect(hero.getByRole("heading", { name: "Pantau sawah. Jaga panen." })).toBeInViewport();
    await expect(page.getByRole("heading", { name: "Baca tanda dari sawah." })).toHaveCount(0);

    const samples = await page.evaluate(async () => {
      const hero = document.querySelector<HTMLElement>("[data-hero]")!;
      const stage = hero.querySelector<HTMLElement>("[data-stage]")!;
      const video = stage.querySelector("video")!;
      const front = document.querySelector<HTMLElement>('[data-botanical="front"]')!;
      const release = hero.offsetHeight - stage.offsetHeight;
      const positions = [
        0,
        release / 2,
        release - 12,
        release - 4,
        release + 4,
        release + 12,
        release - 4,
        release + 4,
      ];
      const samples = [];
      for (const position of positions) {
        window.scrollTo({ top: position, behavior: "instant" });
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const top = front.getBoundingClientRect().top;
        await new Promise((resolve) => setTimeout(resolve, 100));
        const { y, width, height } = video.getBoundingClientRect();
        samples.push({
          scroll: window.scrollY,
          top,
          settledTop: front.getBoundingClientRect().top,
          video: { y, width, height },
          covered: getComputedStyle(stage).visibility === "hidden",
          pastRelease: position > release,
        });
      }
      return samples;
    });
    for (const [index, sample] of samples.entries()) {
      expect(Math.abs(sample.settledTop - sample.top)).toBeLessThan(0.5);
      expect(sample.covered).toBe(sample.pastRelease);
      if (!sample.covered) expect(sample.video).toEqual(samples[0].video);
      if (index > 0) {
        const previous = samples[index - 1];
        expect(Math.abs(sample.top - previous.top + sample.scroll - previous.scroll)).toBeLessThan(0.5);
      }
    }

    await page.locator("#pengantar").evaluate((surface) => {
      window.scrollTo({ top: surface.getBoundingClientRect().top + window.scrollY + 8, behavior: "instant" });
    });
    await expect(page.getByRole("heading", { name: "Dari laporan petani ke peta bersama." })).toBeInViewport();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect
      .poll(() => hero.locator("h1").evaluate((heading) => getComputedStyle(heading.parentElement!).opacity))
      .toBe("1");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("the organic transition preserves the current section on landing page reload", async ({ page }) => {
  const about = page.getByRole("heading", { name: "Dari laporan petani ke peta bersama." });

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const id of ["cara-kerja", "faq"]) {
      const section = page.locator(`#${id}`);
      await page.goto("about:blank");
      await page.goto(`/#${id}`);
      await expect(page.locator("[data-motion-ready]")).toHaveCount(1, { timeout: 15_000 });
      await expect(section).toBeInViewport();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      await expect(section.getByRole("heading", { level: 2 }).first()).toBeInViewport();
      await section.evaluate((element) => element.scrollIntoView({ behavior: "instant" }));
      await page.evaluate(() => window.scrollBy({ top: 80, behavior: "instant" }));
      const anchoredPosition = await page.evaluate(() => window.scrollY);
      await page.reload();
      await expect(page).toHaveURL((url) => url.pathname === "/" && url.hash === `#${id}`);
      await expect(section).toBeInViewport();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(anchoredPosition);
    }

    await page.goto("/");
    await expect(page.locator("[data-motion-ready]")).toHaveCount(1, { timeout: 15_000 });
    await about.scrollIntoViewIfNeeded();
    await expect(about).toBeInViewport();
    const manualPosition = await page.evaluate(() => window.scrollY);
    await page.reload();
    await expect(page).toHaveURL((url) => url.pathname === "/" && url.hash === "");
    await expect(about).toBeInViewport();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(manualPosition);
  }
});

test("the landing, legacy alert link and radar map keep working during a style load", async ({ browser }) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: "block" });
  const page = await context.newPage();
  const styleErrors: string[] = [];
  page.on("pageerror", (error) => styleErrors.push(error.message));
  try {
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Video pembuka VECTOR" }).locator("video")).toBeInViewport();
    await page.goto("/radar");
    await expect(page).toHaveURL((url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar");
    expect((await context.request.get("/api/radar")).status()).toBe(401);

    await page.goto("/radar?view=alerts");
    await expect(page).toHaveURL(
      (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar",
    );
    await expect(page.getByRole("heading", { name: "Selamat datang kembali.", exact: true })).toBeVisible();
    await signIn(context, "Petani radar");

    await page.route("**/maps/karawang-districts.geojson", async (route) => {
      await delay(1200);
      await route.continue();
    });
    await page.route("**/api/weather", (route) =>
      route.fulfill({
        json: {
          observedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
          fetchedAt: new Date().toISOString(),
          windSpeed: 10,
          windDirection: 25,
          humidity: 72,
        },
      }),
    );
    await page.goto("/radar");
    const searchTrigger = page.getByRole("button", { name: "Cari menu dan fitur" });
    await searchTrigger.focus();
    await page.keyboard.press("Control+k");
    const searchDialog = page.getByRole("dialog", { name: "Pencarian menu dashboard" });
    await expect(searchDialog).toBeVisible();
    const searchInput = searchDialog.getByRole("searchbox", { name: "Cari menu atau data yang dapat diakses" });
    await expect(searchInput).toBeFocused();
    await searchInput.fill("Petak");
    await expect(searchDialog.getByRole("link", { name: /Petak pantauan/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchDialog).toBeHidden();
    await expect(searchTrigger).toBeFocused();
    const filter = page.getByLabel("Filter temuan radar");
    await expect(filter).toHaveValue("");
    await filter.selectOption("disease_leaf_blast");
    await expect(page).toHaveURL(/(?:\?|&)finding=disease_leaf_blast(?:&|$)/);
    await expect(page.getByRole("table", { name: "Temuan per kecamatan" })).toContainText("Blas daun");
    await filter.selectOption("");
    await expect(filter).toHaveValue("");
    await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
    await expect(page.getByRole("button", { name: "Perbesar peta" })).toBeVisible();
    await expect.poll(async () => (await page.locator(".map-canvas").boundingBox())?.height ?? 0).toBeGreaterThan(300);
    await expect(page.getByText("Memuat peta Karawang…")).toBeHidden();
    await expect(page.getByText("Data cuaca kedaluwarsa")).toBeVisible();
    await expect(page.getByRole("region", { name: "Tren temuan" }).getByRole("listitem")).toHaveCount(4);
    const search = page.getByLabel("Cari menu dan fitur");
    const accountMenu = page.getByRole("button", { name: "Akun Petani radar, Petani" });
    const [searchBox, accountBox] = await Promise.all([search.boundingBox(), accountMenu.boundingBox()]);
    expect(searchBox?.x ?? Infinity).toBeLessThan(accountBox?.x ?? 0);

    const nav = page.getByRole("navigation", { name: "Navigasi utama" });
    await nav.getByRole("link", { name: "Laporan", exact: true }).click();
    await expect(page).toHaveURL(/\/radar\/reports$/);
    await expect(nav.getByRole("link", { name: "Laporan", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Buat laporan" }).click();
    const reportDialog = page.getByRole("dialog", { name: "Buat laporan" });
    await expect(reportDialog).toBeVisible();
    await expect(page).toHaveURL(/\/radar\/reports\?dialog=create$/);
    await reportDialog.getByRole("button", { name: "Tutup dialog" }).click();
    await expect(reportDialog).toBeHidden();
    await expect(nav.getByRole("link", { name: "Laporan", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

    await page.goto("/radar?view=plots");
    await expect(page).toHaveURL(/\/radar\/plots$/);
    await expect(nav.getByRole("link", { name: "Petak", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Tambah petak" }).click();
    const plotDialog = page.getByRole("dialog", { name: "Tambah petak" });
    await expect(plotDialog).toBeVisible();
    await expect(page.getByLabel("Nama petak")).toBeVisible();
    expect(styleErrors).toEqual([]);
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await context.close();
  }
});

test("the mobile dashboard reserves its bottom navigation and gives a retry after a slow data failure", async ({
  browser,
}) => {
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL, serviceWorkers: "block" });
  const page = await context.newPage();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    await signIn(context, "Petani ponsel");
    let plotsAvailable = false;
    await page.route("**/api/plots", async (route) => {
      if (!plotsAvailable) {
        await gate;
        await route.fulfill({ status: 503, json: { message: "Layanan petak sementara tidak tersedia." } });
      } else {
        await route.fulfill({ json: [] });
      }
    });
    await page.goto("/radar/plots");
    await expect(page.getByRole("status").filter({ hasText: "Memuat petak…" })).toBeAttached();
    const nav = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(nav.getByRole("link", { name: "Petak" })).toHaveAttribute("aria-current", "page");
    expect((await nav.boundingBox())?.y).toBeGreaterThan((page.viewportSize()?.height ?? 0) - 90);
    release();
    await expect(page.getByRole("alert").filter({ hasText: "Daftar petak belum dapat dimuat" })).toBeVisible();
    plotsAvailable = true;
    await page.getByRole("button", { name: "Coba lagi" }).click();
    await expect(page.getByText("Belum ada petak pantauan")).toBeVisible();

    const observedAt = new Date().toISOString();
    await page.route("**/api/reports?page=0", (route) =>
      route.fulfill({
        json: {
          hasMore: false,
          reports: [
            {
              id: "1a57c2b1-1e0e-4b92-bb0c-ddc720dfe084",
              observedAt,
              longitude: 107.2,
              latitude: -6.3,
              districtId: "32-15-03",
              districtName: "Telukjambe Timur",
              notes: "",
              status: "verified",
              severity: "mild",
              reviewNote: null,
              reviewRevision: 1,
              finding: "blast",
            },
          ],
        },
      }),
    );
    await nav.getByRole("link", { name: "Laporan", exact: true }).click();
    const table = page.getByRole("table", { name: "Laporan terkirim" });
    await expect(table).toBeVisible();
    expect(
      await table.evaluate((element) => {
        const scroller = element.parentElement;
        return Boolean(
          scroller &&
          scroller.scrollWidth > scroller.clientWidth &&
          document.documentElement.scrollWidth <= window.innerWidth,
        );
      }),
    ).toBe(true);
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
    await context.close();
  }
});
