import { setTimeout as delay } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import { db } from "../../lib/server/db";
import { account, baseURL, createPhoneGenerator } from "./helpers/pilot-fixtures";

const phone = createPhoneGenerator(60);

test.afterAll(async () => {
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
    await page.goto("/#radar-karawang");
    const radar = page.getByRole("region", { name: "Radar Karawang", exact: true });
    await expect(radar).toHaveAttribute("data-radar-motion", "");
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
    await expect(radar.getByRole("link", { name: "Catat temuan" })).toHaveAttribute("href", "/radar?view=create");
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

    const effects = radar.locator("[data-radar-scan], [data-radar-wave], [data-radar-marker-ripple]");
    const readEffects = () =>
      effects.evaluateAll((elements) =>
        elements.map((element) => Number(element.getAnimations()[0]?.currentTime ?? -1)),
      );
    const phaseAtRest = await readEffects();
    await expect
      .poll(async () => {
        const times = await readEffects();
        return times.length === 9 && times.every((time, index) => time > Math.max(0, phaseAtRest[index]));
      })
      .toBe(true);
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
      (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar?view=create",
    );
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#radar-karawang");
  const radar = page.getByRole("region", { name: "Radar Karawang", exact: true });
  await expect(radar).not.toHaveAttribute("data-radar-motion");
  await expect(radar.getByRole("heading", { name: "Cuaca wilayah" })).toBeVisible();
  await expect(radar.getByRole("heading", { name: "Radar Karawang" })).toBeVisible();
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
    for (const id of ["cara-kerja", "faq"]) {
      const section = page.locator(`#${id}`);
      await page.goto("about:blank");
      await page.goto(`/#${id}`);
      await expect(page.locator("[data-motion-ready]")).toHaveCount(1);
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
    await expect(page.locator("[data-motion-ready]")).toHaveCount(1);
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

    await page.goto("/?view=alerts");
    await expect(page).toHaveURL(
      (url) => url.pathname === "/masuk" && url.searchParams.get("next") === "/radar?view=alerts",
    );
    await expect(page.getByRole("heading", { name: "Selamat datang kembali.", exact: true })).toBeVisible();
    await account(context, phone(), "Petani radar");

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
    await page.getByLabel("Cari menu dan fitur").click();
    const searchDialog = page.getByRole("dialog", { name: "Pencarian menu dashboard" });
    await expect(searchDialog).toBeVisible();
    await searchDialog.getByRole("searchbox", { name: "Cari menu atau data yang dapat diakses" }).fill("Petak");
    await expect(searchDialog.getByRole("button", { name: /Petak pantauan/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchDialog).toBeHidden();
    const filter = page.getByLabel("Filter temuan radar");
    await expect(filter).toHaveValue("");
    await filter.selectOption("blast");
    await filter.selectOption("");
    await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
    await expect(page.getByText("Memuat peta Karawang…")).toBeHidden();
    await expect(page.getByText("Data cuaca kedaluwarsa")).toBeVisible();
    await expect(page.getByRole("region", { name: "Tren temuan terverifikasi" }).getByRole("listitem")).toHaveCount(4);
    await expect(page.getByRole("heading", { name: "Panduan pemeriksaan di lahan" })).toBeVisible();
    expect(styleErrors).toEqual([]);
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await context.close();
  }
});
