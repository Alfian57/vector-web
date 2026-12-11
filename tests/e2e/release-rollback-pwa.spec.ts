import { expect, test } from "@playwright/test";

test("prior image can open a profile and offline data written by the candidate", async ({ page, context }) => {
  test.skip(process.env.VECTOR_RELEASE_ROLLBACK_PWA !== "1", "Runs only in the isolated restore rehearsal.");
  const token = process.env.VECTOR_PROXY_CONTROL_TOKEN;
  if (!token) throw new Error("Rollback PWA test requires the isolated proxy control token.");
  const origin = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000").origin;
  const login = await context.request.post("/api/auth/sign-in/email", {
    headers: { Origin: origin },
    data: { email: "petani@gmail.com", password: "password" },
  });
  expect(login.ok()).toBe(true);
  await page.goto("/radar");
  await expect(page.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible();

  const candidateStorage = await page.evaluate(() => new Promise<{ version: number; accountId?: string; mapBytes: number }>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const stores = ["accounts", "maps"].filter((name) => database.objectStoreNames.contains(name));
      const transaction = database.transaction(stores, "readwrite");
      const accountRequest = transaction.objectStore("accounts").get("account");
      let accountId: string | undefined;
      let mapBytes = 0;
      accountRequest.onsuccess = () => { accountId = accountRequest.result?.account?.id; };
      const maps = transaction.objectStore("maps");
      maps.put({ key: "rollback-profile-map", version: "candidate-fixture", bytes: 12, url: "/maps/karawang.pmtiles", file: new Blob(["candidate map"]) });
      const mapRequest = maps.get("rollback-profile-map");
      mapRequest.onsuccess = () => { mapBytes = mapRequest.result?.file?.size ?? 0; };
      transaction.oncomplete = () => {
        const version = database.version;
        database.close();
        resolve({ version, accountId, mapBytes });
      };
      transaction.onerror = () => reject(transaction.error);
    };
  }));
  expect(candidateStorage.version).toBeGreaterThan(0);
  expect(candidateStorage.accountId).toBe("vektor-demo-farmer-petani");
  expect(candidateStorage.mapBytes).toBeGreaterThan(0);

  const switchResponse = await context.request.post("/__vector-test/switch", {
    headers: { "x-vector-proxy-token": token },
    data: { target: "previous" },
  });
  expect(switchResponse.ok()).toBe(true);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.name));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Radar hama tanaman" })).toBeVisible({ timeout: 30_000 });
  const retained = await page.evaluate(() => new Promise<{ version: number; accountId?: string; mapBytes: number }>((resolve, reject) => {
    const opening = indexedDB.open("vektor");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const database = opening.result;
      const stores = ["accounts", "maps"].filter((name) => database.objectStoreNames.contains(name));
      const transaction = database.transaction(stores, "readonly");
      const accountRequest = transaction.objectStore("accounts").get("account");
      let accountId: string | undefined;
      let mapBytes = 0;
      accountRequest.onsuccess = () => { accountId = accountRequest.result?.account?.id; };
      const mapRequest = transaction.objectStore("maps").get("rollback-profile-map");
      mapRequest.onsuccess = () => { mapBytes = mapRequest.result?.file?.size ?? 0; };
      transaction.oncomplete = () => {
        const version = database.version;
        database.close();
        resolve({ version, accountId, mapBytes });
      };
      transaction.onerror = () => reject(transaction.error);
    };
  }));
  expect(retained).toEqual(candidateStorage);
  expect(pageErrors).toEqual([]);
});
