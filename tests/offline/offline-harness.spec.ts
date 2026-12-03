import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { db } from "../../lib/server/db";
import {
  clearRateLimits,
  createWhatsAppAccount,
  districtOffsetPoint,
  resetMutableState,
  TestSession,
} from "../integration/helpers/test-kit";

test.afterAll(async () => {
  await db().$disconnect();
});

test("IndexedDB sync queue retains reports on connection failure, isolates accounts, and completes on retry", async ({
  browser,
}) => {
  await resetMutableState();

  const baseURL = process.env.INTEGRATION_BASE_URL ?? "http://127.0.0.1:3101";
  const origin = new URL(baseURL).origin;

  // Provision two verified farmers via API/DB without touching product UI pages
  const apiA = new TestSession(baseURL);
  const apiB = new TestSession(baseURL);
  const accountA = await createWhatsAppAccount(apiA, { name: "Petani Antrean A" });
  const accountB = await createWhatsAppAccount(apiB, { name: "Petani Antrean B" });
  const point = await districtOffsetPoint("32-15-03");
  const photo = await sharp({ create: { width: 24, height: 24, channels: 3, background: { r: 25, g: 90, b: 35 } } })
    .jpeg()
    .toBuffer();

  const { execFileSync } = await import("node:child_process");
  const bundleCode = execFileSync(
    "bun",
    ["build", "tests/integration/helpers/offline-harness-entry.ts", "--target=browser", "--format=esm"],
    { encoding: "utf8" },
  );

  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();

  try {
    await context.route("**/__offline-harness", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/__offline-harness.js"></script></body></html>`,
      }),
    );
    await context.route("**/__offline-harness.js", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        body: bundleCode,
      }),
    );

    await page.goto("/__offline-harness");
    await page.waitForFunction(() => Boolean(window.__vektorOffline));

    // Authenticate context as Account A via auth API
    await clearRateLimits();
    const signInA = await page.request.post("/api/auth/sign-in/phone-number", {
      headers: { origin },
      data: { phoneNumber: accountA.phoneNumber, password: accountA.password },
    });
    expect(signInA.ok()).toBe(true);

    const queuedId = randomUUID();
    const observedAt = new Date(Date.now() - 10_000).toISOString();

    await page.evaluate(
      async ({ account, id, observedAt, longitude, latitude, photoBytes }) => {
        const { offlineDb } = window.__vektorOffline;
        const database = offlineDb();
        await database.accounts.put({ key: "account", account });
        await database.queue.put({
          id,
          ownerId: account.id,
          report: {
            id,
            observedAt,
            longitude,
            latitude,
            crop: "rice",
            finding: "blast",
            notes: "Antrean offline",
          },
          photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
        });
      },
      {
        account: { id: accountA.id, name: accountA.name, role: accountA.role },
        id: queuedId,
        observedAt,
        longitude: point.longitude,
        latitude: point.latitude,
        photoBytes: [...photo],
      },
    );

    // 1. Connection failure keeps report in queue and marks nothing sent
    await page.route("**/api/reports", (route) => route.abort("failed"));
    const failureOutcome = await page.evaluate(async () => {
      const { offlineDb, syncReports } = window.__vektorOffline;
      let threw = false;
      try {
        await syncReports();
      } catch {
        threw = true;
      }
      const database = offlineDb();
      return {
        threw,
        queue: await database.queue.toArray(),
        sent: await database.sent.toArray(),
      };
    });
    expect(failureOutcome.threw).toBe(true);
    expect(
      failureOutcome.queue.map((item) => ({
        id: item.id,
        ownerId: item.ownerId,
        claimedUntil: item.claimedUntil,
        error: item.error,
      })),
    ).toEqual([{ id: queuedId, ownerId: accountA.id, claimedUntil: undefined, error: undefined }]);
    expect(failureOutcome.sent).toEqual([]);
    expect(await db().report.count()).toBe(0);
    await page.unroute("**/api/reports");

    // 2. Switching session to Account B must NOT send Account A's queued report
    await clearRateLimits();
    const signInB = await page.request.post("/api/auth/sign-in/phone-number", {
      headers: { origin },
      data: { phoneNumber: accountB.phoneNumber, password: accountB.password },
    });
    expect(signInB.ok()).toBe(true);

    let reportsPostCount = 0;
    await page.route("**/api/reports", (route) => {
      reportsPostCount += 1;
      return route.continue();
    });

    await page.evaluate(
      async ({ account }) => {
        const { offlineDb, syncReports } = window.__vektorOffline;
        await offlineDb().accounts.put({ key: "account", account });
        await syncReports();
      },
      { account: { id: accountB.id, name: accountB.name, role: accountB.role } },
    );
    expect(reportsPostCount).toBe(0);
    expect(await db().report.count()).toBe(0);
    await page.unroute("**/api/reports");

    // 3. Returning to Account A with working connection delivers the queued report and marks it sent
    await clearRateLimits();
    const reloginA = await page.request.post("/api/auth/sign-in/phone-number", {
      headers: { origin },
      data: { phoneNumber: accountA.phoneNumber, password: accountA.password },
    });
    expect(reloginA.ok()).toBe(true);

    const syncedOutcome = await page.evaluate(
      async ({ account }) => {
        const { offlineDb, syncReports } = window.__vektorOffline;
        const database = offlineDb();
        await database.accounts.put({ key: "account", account });
        await syncReports();
        return {
          queue: await database.queue.toArray(),
          sent: await database.sent.toArray(),
        };
      },
      { account: { id: accountA.id, name: accountA.name, role: accountA.role } },
    );
    expect(syncedOutcome.queue).toEqual([]);
    expect(syncedOutcome.sent).toHaveLength(1);
    expect(syncedOutcome.sent[0]).toMatchObject({ id: queuedId, ownerId: accountA.id });
    expect(await db().report.count({ where: { ownerId: accountA.id, clientId: queuedId } })).toBe(1);

    // The server commits this report, but the browser loses the success response.
    const lostAckId = randomUUID();
    await page.evaluate(
      async ({ account, id, photoBytes }) => {
        await window.__vektorOffline.offlineDb().queue.put({
          id,
          ownerId: account.id,
          report: {
            id,
            observedAt: new Date(Date.now() - 4000).toISOString(),
            longitude: 107.348,
            latitude: -6.31,
            crop: "rice",
            finding: "blast",
            notes: "Konfirmasi hilang setelah tersimpan",
          },
          photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
        });
      },
      { account: { id: accountA.id, name: accountA.name, role: accountA.role }, id: lostAckId, photoBytes: [...photo] },
    );
    await page.route("**/api/reports", async (route) => {
      await route.fetch();
      await route.abort("failed");
    });
    const lostAckFailed = await page.evaluate(async () => {
      try {
        await window.__vektorOffline.syncReports();
        return false;
      } catch {
        return true;
      }
    });
    expect(lostAckFailed).toBe(true);
    const lostAckQueue = await page.evaluate(async (id) => window.__vektorOffline.offlineDb().queue.get(id), lostAckId);
    expect(lostAckQueue).toMatchObject({ id: lostAckId });
    expect(lostAckQueue).not.toHaveProperty("claimedUntil");
    expect(lostAckQueue).not.toHaveProperty("error");
    expect(await db().report.count({ where: { ownerId: accountA.id, clientId: lostAckId } })).toBe(1);
    await page.unroute("**/api/reports");
    await page.evaluate(() => window.__vektorOffline.syncReports());
    expect(await db().report.count({ where: { ownerId: accountA.id, clientId: lostAckId } })).toBe(1);
    expect(await page.evaluate((id) => window.__vektorOffline.offlineDb().queue.get(id), lostAckId)).toBeUndefined();

    const firstId = "00000000-0000-4000-8000-000000000001";
    const correctedId = "00000000-0000-4000-8000-000000000002";
    const editor = await context.newPage();
    await editor.goto("/__offline-harness");
    await editor.waitForFunction(() => Boolean(window.__vektorOffline));
    await page.evaluate(
      async ({ ownerId, firstId, correctedId, point, observedAt, photoBytes }) => {
        const database = window.__vektorOffline.offlineDb();
        await database.queue.bulkPut(
          [firstId, correctedId].map((id) => ({
            id,
            ownerId,
            report: {
              id,
              observedAt,
              longitude: point.longitude,
              latitude: point.latitude,
              crop: "rice",
              finding: "blast",
              notes: "Catatan sebelum koreksi",
            },
            photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
            error: id === correctedId ? "Perlu diperbaiki" : undefined,
          })),
        );
      },
      { ownerId: accountA.id, firstId, correctedId, point, observedAt, photoBytes: [...photo] },
    );
    let sending = 0;
    await page.route("**/api/reports", async (route) => {
      if (++sending === 1) {
        await editor.evaluate(async (id) => {
          const database = window.__vektorOffline.offlineDb();
          const row = await database.queue.get(id);
          if (!row?.error) throw new Error("Expected a report awaiting correction");
          await database.queue.update(id, {
            report: { ...row.report, notes: "Catatan setelah koreksi" },
            error: undefined,
          });
        }, correctedId);
      }
      await route.continue();
    });
    await page.evaluate(() => window.__vektorOffline.syncReports());
    expect(sending).toBe(2);
    expect(await db().report.findFirst({ where: { clientId: correctedId }, select: { notes: true } })).toEqual({
      notes: "Catatan setelah koreksi",
    });
    await page.unroute("**/api/reports");

    await editor.close();
    await page.unroute("**/api/reports");

    // Concurrent sync callers claim the same row once and only submit once.
    const concurrentId = randomUUID();
    await page.evaluate(
      async ({ account, id, photoBytes }) => {
        await window.__vektorOffline.offlineDb().queue.put({
          id,
          ownerId: account.id,
          report: {
            id,
            observedAt: new Date(Date.now() - 3000).toISOString(),
            longitude: 107.349,
            latitude: -6.311,
            crop: "rice",
            finding: "blast",
            notes: "Sinkronisasi bersamaan",
          },
          photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
        });
      },
      { account: { id: accountA.id, name: accountA.name, role: accountA.role }, id: concurrentId, photoBytes: [...photo] },
    );
    let concurrentPosts = 0;
    await page.route("**/api/reports", async (route) => {
      concurrentPosts++;
      await route.continue();
    });
    await page.evaluate(async () => {
      const { syncReports } = window.__vektorOffline;
      await Promise.all([syncReports(), syncReports()]);
    });
    expect(concurrentPosts).toBe(1);
    expect(await db().report.count({ where: { ownerId: accountA.id, clientId: concurrentId } })).toBe(1);
    await page.unroute("**/api/reports");

    // 5. Non-retryable 422 response records error on queue item instead of dropping it.
    const badId = randomUUID();
    await page.evaluate(
      async ({ account, id, photoBytes }) => {
        const { offlineDb, syncReports } = window.__vektorOffline;
        const database = offlineDb();
        await database.queue.put({
          id,
          ownerId: account.id,
          report: {
            id,
            observedAt: new Date(Date.now() - 5000).toISOString(),
            longitude: 107.6191,
            latitude: -6.9175,
            crop: "rice",
            finding: "blast",
            notes: "Luar wilayah",
          },
          photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
        });
        await syncReports();
      },
      { account: { id: accountA.id, name: accountA.name, role: accountA.role }, id: badId, photoBytes: [...photo] },
    );
    const badQueueItem = await page.evaluate(async (id) => window.__vektorOffline.offlineDb().queue.get(id), badId);
    expect(badQueueItem?.error).toContain("Karawang");

    // Malformed successful acknowledgements cannot remove a queued report.
    const invalidAckId = randomUUID();
    await page.evaluate(
      async ({ ownerId, id, photoBytes, location }) => {
        await window.__vektorOffline.offlineDb().queue.put({
          id,
          ownerId,
          report: {
            id,
            observedAt: new Date(Date.now() - 2000).toISOString(),
            longitude: location.longitude,
            latitude: location.latitude,
            crop: "rice",
            finding: "blast",
            notes: "Respons sukses tidak valid",
          },
          photo: new Blob([new Uint8Array(photoBytes)], { type: "image/jpeg" }),
        });
      },
      { ownerId: accountA.id, id: invalidAckId, photoBytes: [...photo], location: point },
    );
    await page.route("**/api/reports", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ accepted: true }) }),
    );
    const malformedAckFailed = await page.evaluate(async () => {
      try {
        await window.__vektorOffline.syncReports();
        return false;
      } catch {
        return true;
      }
    });
    expect(malformedAckFailed).toBe(true);
    const invalidAcknowledgement = await page.evaluate(async (id) => {
      const database = window.__vektorOffline.offlineDb();
      return { queued: await database.queue.get(id), sent: await database.sent.get(id) };
    }, invalidAckId);
    expect(invalidAcknowledgement.queued).toMatchObject({ id: invalidAckId });
    expect(invalidAcknowledgement.queued).not.toHaveProperty("claimedUntil");
    expect(invalidAcknowledgement.queued).not.toHaveProperty("error");
    expect(invalidAcknowledgement.sent).toBeUndefined();

    await page.unroute("**/api/reports");
    await page.route("**/api/reports", async (route) => {
      await page.evaluate(async (id) => {
        await window.__vektorOffline.offlineDb().queue.update(id, {
          claimToken: "newer-attempt",
          claimedUntil: Date.now() + 45_000,
        });
      }, invalidAckId);
      await route.fulfill({ json: { id: "stale-ack" } });
    });
    const staleAcknowledgement = await page.evaluate(async (id) => {
      const { offlineDb, syncReports } = window.__vektorOffline;
      await syncReports();
      const database = offlineDb();
      return { queued: await database.queue.get(id), sent: await database.sent.get(id) };
    }, invalidAckId);
    expect(staleAcknowledgement.queued).toMatchObject({ id: invalidAckId, claimToken: "newer-attempt" });
    expect(staleAcknowledgement.sent).toBeUndefined();

    await page.unroute("**/api/reports");
    let recoveryPosts = 0;
    await page.route("**/api/reports", (route) => {
      recoveryPosts++;
      return route.continue();
    });
    const waiting = await page.evaluate(() => window.__vektorOffline.syncReports());
    expect(waiting.waitingForClaim).toBe(true);
    expect(recoveryPosts).toBe(0);

    const recovered = await page.evaluate(async (id) => {
      const { offlineDb, syncReports } = window.__vektorOffline;
      const database = offlineDb();
      await database.queue.update(id, { claimedUntil: Date.now() - 1 });
      const result = await syncReports();
      return { ...result, sent: await database.sent.get(id) };
    }, invalidAckId);
    expect(recoveryPosts).toBe(1);
    expect(recovered.waitingForClaim).toBe(false);
    expect(recovered.sent).toMatchObject({ id: invalidAckId, ownerId: accountA.id });
  } finally {
    await page.unrouteAll({ behavior: "wait" });
    await context.close();
  }
});
