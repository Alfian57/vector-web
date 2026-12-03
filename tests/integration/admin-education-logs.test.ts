import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { educationSaveResponseSchema } from "../../lib/api-contracts";
import type { EducationArticleSummary, Page } from "../../lib/domain";
import { adminReportTrend, recentAdminActivity } from "../../lib/server/admin-overview";
import { db } from "../../lib/server/db";
import {
  createEmailUserInDb,
  districtOffsetPoint,
  makeJpeg,
  resetMutableState,
  submitReport,
  TestSession,
} from "./helpers/test-kit";

const documentWithText = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

describe("P1.8 admin access, education publishing, image privacy, and audit logs", () => {
  beforeEach(async () => {
    await resetMutableState();
  });
  afterAll(async () => {
    await db().$disconnect();
  });

  test("groups report submissions in four WIB weeks, preserving zero weeks and excluding future reports", async () => {
    const asOf = new Date("2026-06-28T18:00:00Z");
    expect(await adminReportTrend(asOf)).toMatchObject([{ count: 0 }, { count: 0 }, { count: 0 }, { count: 0 }]);

    const farmer = new TestSession();
    const user = await createEmailUserInDb({ email: "trend@test.invalid", name: "Petani Uji" });
    expect(
      (await farmer.postJson("/api/auth/sign-in/email", { email: user.email, password: user.password })).status,
    ).toBe(200);
    const { longitude, latitude } = await districtOffsetPoint("32-15-13");
    const photo = await makeJpeg();
    for (const timestamp of [
      "2026-06-01T16:59:59.999Z",
      "2026-06-01T17:00:00Z",
      "2026-06-08T16:59:59.999Z",
      "2026-06-08T17:00:00Z",
      "2026-06-28T17:00:00Z",
      "2026-06-28T18:00:00.001Z",
    ]) {
      const response = await submitReport(farmer, user.id, { longitude, latitude, photo });
      expect(response.status).toBe(201);
      const { id } = (await response.json()) as { id: string };
      await db().report.update({ where: { id }, data: { submittedAt: new Date(timestamp) } });
    }
    expect(await adminReportTrend(asOf)).toEqual([
      { startOn: "2026-06-02", endOn: "2026-06-08", count: 2 },
      { startOn: "2026-06-09", endOn: "2026-06-15", count: 1 },
      { startOn: "2026-06-16", endOn: "2026-06-22", count: 0 },
      { startOn: "2026-06-23", endOn: "2026-06-29", count: 1 },
    ]);
  });

  test("previews five recent activities and excludes page views", async () => {
    expect(await recentAdminActivity()).toEqual([]);
    await db().activityLog.createMany({
      data: ["worker", "account", "education", "api", "auth", "worker", "page"].map((category, index) => ({
        category,
        kind: category === "worker" ? "system" : "audit",
        action: category === "page" ? "page.view" : category,
        summary: `Aktivitas ${index}`,
        createdAt: new Date(Date.UTC(2026, 5, 1, index)),
      })),
    });
    const entries = await recentAdminActivity();
    expect(entries.map((entry) => entry.summary)).toEqual([
      "Aktivitas 5",
      "Aktivitas 4",
      "Aktivitas 3",
      "Aktivitas 2",
      "Aktivitas 1",
    ]);
    expect(entries.every((entry) => entry.category !== "page")).toBe(true);
  });

  test("restricts admin APIs and manages accounts while revoking banned sessions", async () => {
    const admin = new TestSession();
    const farmer = new TestSession();
    const adminUser = await createEmailUserInDb({ email: "admin@test.invalid", name: "Admin Uji", role: "admin" });
    const farmerUser = await createEmailUserInDb({ email: "farmer@test.invalid", name: "Petani Uji" });
    expect(
      (await admin.postJson("/api/auth/sign-in/email", { email: adminUser.email, password: adminUser.password }))
        .status,
    ).toBe(200);
    expect(
      (await farmer.postJson("/api/auth/sign-in/email", { email: farmerUser.email, password: farmerUser.password }))
        .status,
    ).toBe(200);

    expect((await farmer.get("/api/admin/overview")).status).toBe(403);
    expect((await farmer.get("/api/admin/search?q=Petani")).status).toBe(403);
    expect((await admin.get("/api/search?q=Petani")).status).toBe(403);
    expect((await admin.get("/api/admin/search?q=Petani")).status).toBe(200);
    expect((await admin.postJson("/api/auth/admin/ban-user", { userId: farmerUser.id })).status).toBe(403);
    const accounts = await admin.get("/api/admin/accounts");
    expect(accounts.status).toBe(200);
    const listed = (await accounts.json()) as { accounts: Record<string, unknown>[] };
    expect(listed.accounts.some((row) => row.id === farmerUser.id)).toBe(true);
    expect(listed.accounts[0]).not.toHaveProperty("password");

    expect(
      (await admin.patchJson(`/api/admin/accounts/${farmerUser.id}`, { action: "role", role: "officer" })).status,
    ).toBe(200);
    expect((await db().user.findUniqueOrThrow({ where: { id: farmerUser.id } })).role).toBe("officer");
    expect(
      (
        await admin.patchJson(`/api/admin/accounts/${farmerUser.id}`, {
          action: "ban",
          reason: "Akun uji perlu ditinjau.",
        })
      ).status,
    ).toBe(200);
    expect(await farmer.get("/api/session").then((response) => response.json())).toBeNull();
    expect((await admin.patchJson(`/api/admin/accounts/${farmerUser.id}`, { action: "unban" })).status).toBe(200);
    expect(
      (await admin.patchJson(`/api/admin/accounts/${adminUser.id}`, { action: "role", role: "officer" })).status,
    ).toBe(403);
  });

  test("keeps drafts private, publishes rich content, protects draft images, and records audit events", async () => {
    const admin = new TestSession();
    const visitor = new TestSession();
    const adminUser = await createEmailUserInDb({ email: "editor@test.invalid", name: "Editor Uji", role: "admin" });
    const farmerUser = await createEmailUserInDb({ email: "reader@test.invalid", name: "Pembaca Uji" });
    expect(
      (await admin.postJson("/api/auth/sign-in/email", { email: adminUser.email, password: adminUser.password }))
        .status,
    ).toBe(200);
    expect(
      (await visitor.postJson("/api/auth/sign-in/email", { email: farmerUser.email, password: farmerUser.password }))
        .status,
    ).toBe(200);

    const content = documentWithText("Lakukan pengamatan pada beberapa rumpun dan catat perubahan yang terlihat.");
    const draftInput = {
      title: "Panduan pengamatan uji",
      category: "Pengamatan",
      summary: "Panduan pengamatan untuk menguji akses dan penyuntingan artikel.",
      content,
      status: "draft",
    };
    const created = await admin.postJson("/api/admin/education", draftInput);
    expect(created.status).toBe(201);
    const draft = educationSaveResponseSchema.parse(await created.json());
    expect((await visitor.get(`/api/education/${draft.slug}`)).status).toBe(404);

    const form = new FormData();
    form.set("image", new Blob([new Uint8Array(await makeJpeg())], { type: "image/jpeg" }), "pengamatan.jpg");
    const uploaded = await admin.request(`/api/admin/education/${draft.id}/images`, { method: "POST", body: form });
    expect(uploaded.status).toBe(201);
    const media = (await uploaded.json()) as { id: string; src: string };
    expect((await visitor.get(media.src)).status).toBe(404);
    expect((await admin.get(media.src)).status).toBe(200);

    const publishedContent = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Periksa beberapa rumpun sebelum menentukan langkah." }] },
        { type: "image", attrs: { src: media.src, alt: "Contoh foto pengamatan" } },
      ],
    };
    const published = await admin.patchJson(`/api/admin/education/${draft.id}`, {
      ...draftInput,
      content: publishedContent,
      status: "published",
      expectedUpdatedAt: draft.updatedAt,
    });
    expect(published.status).toBe(200);
    const publishedArticle = educationSaveResponseSchema.parse(await published.json());
    expect(publishedArticle.updatedAt).not.toBe(draft.updatedAt);

    const staleEdit = await admin.patchJson(`/api/admin/education/${draft.id}`, {
      ...draftInput,
      expectedUpdatedAt: draft.updatedAt,
    });
    expect(staleEdit.status).toBe(409);
    expect((await visitor.get(`/api/education/${draft.slug}`)).status).toBe(200);
    expect((await visitor.get(media.src)).status).toBe(200);
    expect((await visitor.get(`/edukasi/${draft.slug}`)).status).toBe(200);

    const logs = await admin.get("/api/admin/logs?category=education");
    expect(logs.status).toBe(200);
    const entries = (await logs.json()) as Page<{ action: string; outcome: string }>;
    expect(entries.entries.some((entry) => entry.action === "education.article.created")).toBe(true);
    expect(entries.entries.some((entry) => entry.action === "education.article.published")).toBe(true);

    const articles = await admin.get("/api/admin/education");
    expect(articles.status).toBe(200);
    const collection = (await articles.json()) as Page<EducationArticleSummary>;
    const listed = collection.entries.find((article) => article.id === draft.id);
    expect(listed?.status).toBe("published");
    expect(listed).not.toHaveProperty("content");

    expect((await admin.deleteJson(`/api/admin/education/${draft.id}`)).status).toBe(200);
    expect((await visitor.get(`/api/education/${draft.slug}`)).status).toBe(404);
    expect((await admin.patchJson(`/api/admin/education/${draft.id}`, { action: "restore" })).status).toBe(200);
    expect((await visitor.get(`/api/education/${draft.slug}`)).status).toBe(404);
    const restored = await db().educationArticle.findUniqueOrThrow({ where: { id: draft.id } });
    expect(restored.status).toBe("draft");
    expect(restored.publishedAt).toBeNull();
  }, 90_000);

  test("serves only published articles to visitors and protects dashboard pages", async () => {
    const visitor = new TestSession();
    expect((await visitor.get("/edukasi")).status).toBe(200);
    expect((await visitor.get("/admin")).status).toBe(307);
    expect((await visitor.get("/admin/accounts")).status).toBe(307);
    expect((await visitor.get("/api/admin/accounts")).status).toBe(401);
  });
});
