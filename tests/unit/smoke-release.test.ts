import { afterEach, expect, test } from "bun:test";
import { ReleaseSmokeFailure, runReleaseSmoke } from "../../scripts/smoke-release";

const roles = ["farmer", "officer", "admin"] as const;
const config = {
  baseUrl: "http://127.0.0.1",
  expectedSha: "a".repeat(40),
  expectedDataset: "vector-web-jury-2026",
  accounts: {
    farmer: { email: "farmer@example.test", password: "test-password" },
    officer: { email: "officer@example.test", password: "test-password" },
    admin: { email: "admin@example.test", password: "test-password" },
  },
};

const servers: Array<ReturnType<typeof Bun.serve>> = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
});

function startServer({
  commit = config.expectedSha,
  wrongRole,
  alertStatus,
  htmlPath,
}: { commit?: string; wrongRole?: (typeof roles)[number]; alertStatus?: number; htmlPath?: string } = {}) {
  let alertRequests = 0;
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/") return new Response("VECTOR", { headers: { "Content-Type": "text/html" } });
      if (url.pathname === "/release.json") return Response.json({ commit });
      if (url.pathname === "/api/auth/sign-in/email" && request.method === "POST") {
        const body = (await request.json()) as { email?: string };
        const role = roles.find((candidate) => config.accounts[candidate].email === body.email);
        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json", "Set-Cookie": `session=${role}; Path=/; HttpOnly` },
        });
      }
      if (url.pathname === "/api/session") {
        const role = request.headers.get("cookie")?.match(/session=(farmer|officer|admin)/)?.[1];
        const response = Response.json(
          role
            ? { id: role, name: role, role: role === wrongRole ? (role === "farmer" ? "admin" : "farmer") : role }
            : null,
        );
        response.headers.set("X-Vektor-Dataset", config.expectedDataset);
        return response;
      }
      if (url.pathname === "/api/alerts") {
        alertRequests++;
        if (alertStatus) return new Response("unavailable", { status: alertStatus });
        return Response.json([]);
      }
      if (htmlPath === url.pathname) return new Response("<html>error</html>", { headers: { "Content-Type": "text/html" } });
      if (url.pathname === "/api/radar") return Response.json({ updatedAt: new Date(0).toISOString(), summaries: [] });
      if (url.pathname === "/api/reports") return Response.json({ reports: [], hasMore: false });
      if (url.pathname === "/api/ppl/surveys") return Response.json({ entries: [], hasMore: false });
      if (url.pathname === "/api/admin/overview") {
        return Response.json({
          asOf: new Date(0).toISOString(),
          accounts: { total: 0, banned: 0, farmers: 0, officers: 0, admins: 0 },
          reports: { pending: 0, verified: 0, rejected: 0 },
          education: { draft: 0, published: 0 },
          worker: [],
          push: { pending: 0, failed: 0 },
          weatherFetchedAt: null,
        });
      }
      if (url.pathname === "/api/admin/education") return Response.json({ entries: [], hasMore: false, totalPages: 0 });
      return new Response("not found", { status: 404 });
    },
  });
  servers.push(server);
  return { ...config, baseUrl: `http://127.0.0.1:${server.port}`, getAlertRequests: () => alertRequests };
}

test("authenticated smoke validates all three role surfaces on a matching release", async () => {
  await runReleaseSmoke(startServer());
});

test("authenticated smoke fails after the bounded retries when an API returns 503", async () => {
  const fake = startServer({ alertStatus: 503 });
  const startedAt = Date.now();
  await expect(runReleaseSmoke(fake)).rejects.toThrow("farmer GET /api/alerts returned HTTP 503");
  expect(Date.now() - startedAt).toBeLessThan(10_000);
  expect(fake.getAlertRequests()).toBe(3);
});

test("authenticated smoke rejects a release with the wrong account role", async () => {
  await expect(runReleaseSmoke(startServer({ wrongRole: "farmer" }))).rejects.toThrow(ReleaseSmokeFailure);
});

test("authenticated smoke rejects an HTML API response", async () => {
  await expect(runReleaseSmoke(startServer({ htmlPath: "/api/radar" }))).rejects.toThrow("non-JSON response");
});

test("authenticated smoke rejects a SHA that does not match the deployed release", async () => {
  await expect(runReleaseSmoke(startServer({ commit: "b".repeat(40) }))).rejects.toThrow("SHA does not match");
});
