import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("candidate image publishes education, stores it offline, and serves its image without network", async ({ browser, baseURL }) => {
  test.skip(process.env.VECTOR_RELEASE_IMAGE_SMOKE !== "1", "Runs only against the immutable release image lab.");
  if (!baseURL) throw new Error("Release image test requires E2E_BASE_URL.");

  const admin = await browser.newContext({ baseURL });
  const visitor = await browser.newContext({ baseURL });
  const adminRequest = admin.request;
  const origin = new URL(baseURL).origin;
  try {
    const adminCookie = process.env.VECTOR_RELEASE_ADMIN_COOKIE?.trim();
    if (adminCookie) {
      const cookies = adminCookie.split(/;\s*/).flatMap((cookie) => {
        const separator = cookie.indexOf("=");
        if (separator <= 0) return [];
        return [{ name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: origin }];
      });
      expect(cookies.length, "The authenticated release smoke must provide an Admin session cookie.").toBeGreaterThan(0);
      await admin.addCookies(cookies);
    } else {
      const signIn = await adminRequest.post("/api/auth/sign-in/email", {
        headers: { Origin: origin },
        data: { email: "admin@gmail.com", password: "password" },
      });
      expect(signIn.ok(), `Admin sign-in returned HTTP ${signIn.status()}.`).toBe(true);
    }

    const articleInput = {
      title: `Uji rilis materi offline ${randomUUID().slice(0, 8)}`,
      category: "Pengamatan",
      summary: "Materi sementara untuk memeriksa image rilis dan akses offline.",
      status: "draft",
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Materi uji rilis." }] }] },
    };
    const createdResponse = await adminRequest.post("/api/admin/education", {
      headers: { Origin: origin },
      data: articleInput,
    });
    expect(createdResponse.status()).toBe(201);
    const draft = await createdResponse.json() as { id: string; slug: string; updatedAt: string };
    expect(draft.id).toBeTruthy();
    expect(draft.slug).toBeTruthy();

    const draftAccess = await visitor.request.get(`/api/education/${encodeURIComponent(draft.slug)}`);
    expect(draftAccess.status()).toBe(404);

    const image = await sharp({
      create: { width: 48, height: 48, channels: 3, background: { r: 48, g: 126, b: 64 } },
    }).jpeg().toBuffer();
    const uploadResponse = await adminRequest.post(`/api/admin/education/${draft.id}/images`, {
      headers: { Origin: origin },
      multipart: { image: { name: "release-image.jpg", mimeType: "image/jpeg", buffer: image } },
    });
    expect(uploadResponse.status()).toBe(201);
    const uploaded = await uploadResponse.json() as { src: string };

    const articleContent = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Materi uji rilis dapat dibaca ketika offline." }] },
        { type: "image", attrs: { src: uploaded.src, alt: "Gambar uji offline" } },
      ],
    };
    const publishResponse = await adminRequest.patch(`/api/admin/education/${draft.id}`, {
      headers: { Origin: origin },
      data: { ...articleInput, content: articleContent, status: "published", expectedUpdatedAt: draft.updatedAt },
    });
    expect(publishResponse.ok(), `Publishing returned HTTP ${publishResponse.status()}.`).toBe(true);
    const publishedPage = await visitor.newPage();
    await publishedPage.goto(`/edukasi/${encodeURIComponent(draft.slug)}`);
    await expect(publishedPage.getByRole("heading", { level: 1, name: articleInput.title })).toBeVisible();
    await expect(publishedPage.getByText("Materi uji rilis dapat dibaca ketika offline.")).toBeVisible();
    await expect(publishedPage.locator("main img").first()).toBeVisible();
    await publishedPage.getByRole("button", { name: "Simpan untuk offline" }).click();
    await expect(publishedPage.getByText("Panduan siap dibaca offline.")).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => publishedPage.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

    await visitor.setOffline(true);
    await publishedPage.goto(`/edukasi/${encodeURIComponent(draft.slug)}`);
    await expect(publishedPage).toHaveURL(/\/offline\?view=education&article=/);
    await expect(publishedPage.getByRole("heading", { name: articleInput.title, exact: true })).toBeVisible();
    const offlineImage = publishedPage.locator('main img[src^="blob:"]').first();
    await expect(offlineImage).toBeVisible();
    await expect.poll(() => offlineImage.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  } finally {
    await visitor.close();
    await admin.close();
  }
});
