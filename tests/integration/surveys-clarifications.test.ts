import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import type { Alert, Report } from "../../lib/domain";
import { dashboardPageSize } from "../../lib/pagination";
import { officerSurveyCopySchema } from "../../lib/surveys";
import { db } from "../../lib/server/db";
import {
  createEmailUserInDb, districtOffsetPoint, makeJpeg, resetMutableState, submitReport, TestSession,
} from "./helpers/test-kit";

const districtId = "32-15-20";
const finding = "disease_common_rust";
const verified = { status: "verified", crop: "corn", finding, severity: "mild", note: "" };

async function account(role: "farmer" | "officer") {
  const user = await createEmailUserInDb({ email: `${randomUUID()}@example.test`, name: role, role });
  const session = new TestSession();
  const result = await session.postJson("/api/auth/sign-in/email", { email: user.email, password: user.password });
  expect(result.status).toBe(200);
  return { session, id: user.id };
}

describe("surveys and requests for report evidence", () => {
  beforeEach(resetMutableState);
  afterAll(async () => { await db().$disconnect(); });

  test("sorts wait times, restricts evidence to the owner, and requeues the same report", async () => {
    const [farmer, other, officer] = await Promise.all([account("farmer"), account("farmer"), account("officer")]);
    const point = await districtOffsetPoint(districtId);
    const first = await submitReport(farmer.session, farmer.id, { longitude: point.longitude, latitude: point.latitude });
    expect(first.status).toBe(201);
    const oldest = ((await first.json()) as { id: string }).id;
    const second = await submitReport(farmer.session, farmer.id, { longitude: point.longitude, latitude: point.latitude });
    expect(second.status).toBe(201);
    const newest = ((await second.json()) as { id: string }).id;
    await db().report.update({ where: { id: oldest }, data: { submittedAt: new Date(Date.now() - 60_000) } });
    const ordered = async (status: string, sort: string) => {
      const response = await officer.session.get(`/api/reports?scope=ppl&status=${status}&sort=${sort}`);
      expect(response.status).toBe(200);
      return ((await response.json()) as { reports: Report[] }).reports.map(({ id }) => id);
    };
    expect(await ordered("pending", "oldest")).toEqual([oldest, newest]);
    expect(await ordered("pending", "newest")).toEqual([newest, oldest]);

    const path = `/api/reports/${oldest}/clarifications`;
    const requestId = randomUUID();
    const input = { id: requestId, message: "Tambahkan foto dekat", evidenceRevision: 0 };
    expect((await farmer.session.postJson(path, input)).status).toBe(403);
    expect((await officer.session.postJson(path, input)).status).toBe(201);
    expect((await officer.session.postJson(path, input)).status).toBe(200);
    expect((await officer.session.postJson(path, { ...input, id: randomUUID() })).status).toBe(409);
    expect(await ordered("pending", "oldest")).toEqual([newest]);
    expect(await ordered("needs_info", "oldest")).toEqual([oldest]);
    expect((await officer.session.patchJson(`/api/reports/${oldest}/review`, verified)).status).toBe(409);
    expect((await other.session.get(path)).status).toBe(404);
    const inbox = (await (await farmer.session.get("/api/alerts")).json()) as Alert[];
    expect(inbox.some(({ action }) => action?.kind === "clarification" && action.reportId === oldest)).toBe(true);
    expect(await (await other.session.get("/api/alerts")).json()).toEqual([]);

    const response = new FormData();
    response.set("note", "Bercak pada daun bawah");
    response.set("photo", new Blob([new Uint8Array(await makeJpeg())], { type: "image/jpeg" }), "detail.jpg");
    response.set("requestId", requestId);
    const respond = (user: typeof farmer) => user.session.request(path, {
      method: "PATCH", body: response, headers: { "x-vektor-account": user.id },
    });
    expect((await respond(other)).status).toBe(404);
    expect((await respond(farmer)).status).toBe(200);
    expect((await respond(farmer)).status).toBe(200);
    expect(await ordered("pending", "oldest")).toEqual([newest, oldest]);
    expect((await other.session.get(`${path}?photo=${requestId}`)).status).toBe(404);
    expect((await officer.session.get(`${path}?photo=${requestId}`)).headers.get("content-type")).toBe("image/jpeg");
    expect((await officer.session.patchJson(`/api/reports/${oldest}/review`, verified)).status).toBe(409);
    expect((await officer.session.patchJson(`/api/reports/${oldest}/review`, { ...verified, evidenceRevision: 1 })).status).toBe(200);
  });

  test("opens an active cluster survey, counts distinct verified plots and freezes its closure", async () => {
    const [farmer, other, officer] = await Promise.all([account("farmer"), account("farmer"), account("officer")]);
    const point = await districtOffsetPoint(districtId);
    const plotId = randomUUID();
    const addPlot = await farmer.session.postJson("/api/plots", { ...point, id: plotId, name: "Petak jagung" });
    expect(addPlot.status).toBe(201);

    for (const shift of [-15, 0, 15]) {
      const loc = await districtOffsetPoint(districtId, shift);
      const first = await submitReport(farmer.session, farmer.id, { longitude: loc.longitude, latitude: loc.latitude, crop: "corn", finding });
      expect(first.status).toBe(201);
      const { id } = (await first.json()) as { id: string };
      expect((await officer.session.patchJson(`/api/reports/${id}/review`, verified)).status).toBe(200);
    }
    const alerts = (await (await farmer.session.get("/api/alerts")).json()) as Alert[];
    expect(alerts.some(({ action }) => action?.kind === "cluster" && action.finding === finding)).toBe(true);

    const surveyId = randomUUID();
    const survey = { id: surveyId, districtId, crop: "corn", finding, dueAt: new Date(Date.now() + 600_000).toISOString(), targetPlots: 3 };
    expect((await farmer.session.postJson("/api/ppl/surveys", survey)).status).toBe(403);
    expect((await officer.session.postJson("/api/ppl/surveys", survey)).status).toBe(201);
    expect((await officer.session.postJson("/api/ppl/surveys", survey)).status).toBe(200);
    expect((await other.session.get(`/api/surveys/${surveyId}`)).status).toBe(404);
    const staffCopyPath = "/api/ppl/surveys/offline";
    const headers = { "x-vektor-account": officer.id };
    expect((await new TestSession().get(staffCopyPath)).status).toBe(401);
    expect((await farmer.session.get(staffCopyPath, { headers: { "x-vektor-account": farmer.id } })).status).toBe(403);
    expect((await officer.session.get(staffCopyPath, { headers: { "x-vektor-account": other.id } })).status).toBe(403);
    expect((await other.session.postJson("/api/plots", { ...point, id: randomUUID(), name: "Petak bukan peserta" })).status).toBe(201);
    const districts = await db().district.findMany({ where: { id: { not: districtId } }, take: dashboardPageSize, select: { id: true } });
    const outside = await districtOffsetPoint(districts[0].id);
    expect((await farmer.session.postJson("/api/plots", { ...outside, id: randomUUID(), name: "Petak luar kecamatan" })).status).toBe(201);
    await db().survey.createMany({ data: districts.map(({ id }) => ({
      id: randomUUID(), districtId: id, crop: "corn", finding, dueAt: new Date(survey.dueAt), targetPlots: 1, authorId: officer.id,
    })) });
    const response = await officer.session.get(staffCopyPath, { headers });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const saved = officerSurveyCopySchema.parse(await response.json());
    expect(saved.surveys.length).toBe(dashboardPageSize + 1);
    expect(saved.surveys.find(({ id }) => id === surveyId)?.plots).toEqual([
      { id: plotId, name: "Petak jagung", longitude: point.longitude, latitude: point.latitude },
    ]);
    expect(Date.parse(saved.validUntil) - Date.parse(saved.savedAt)).toBeLessThanOrEqual(72 * 60 * 60 * 1000);
    const invite = await farmer.session.get(`/api/surveys/${surveyId}`);
    expect(await invite.json()).toMatchObject({ plots: [{ id: plotId }] });

    const observedAt = new Date().toISOString();
    const submission = { ...point, observedAt, crop: "corn", finding: "healthy", surveyId, plotId, id: randomUUID() };
    expect((await submitReport(other.session, other.id, submission)).status).toBe(422);
    const healthy = await submitReport(farmer.session, farmer.id, submission);
    expect(healthy.status).toBe(201);
    const reportId = ((await healthy.json()) as { id: string }).id;
    expect((await officer.session.patchJson(`/api/reports/${reportId}/review`, { ...verified, finding: "healthy" })).status).toBe(200);
    const duplicatePlot = await submitReport(farmer.session, farmer.id, { ...submission, id: randomUUID() });
    const duplicateId = ((await duplicatePlot.json()) as { id: string }).id;
    expect((await officer.session.patchJson(`/api/reports/${duplicateId}/review`, { ...verified, finding: "healthy" })).status).toBe(200);

    const path = `/api/ppl/surveys/${surveyId}`;
    const progress = async () => (await (await officer.session.get(path)).json()) as { progress: unknown };
    expect((await progress()).progress).toMatchObject({ verified: 1, healthy: 1, targetFinding: 0 });
    expect(await db().radarCount.count({ where: { districtId, finding: "healthy" } })).toBe(0);
    expect((await officer.session.patchJson(path, { note: "Cakupan demo dicatat." })).status).toBe(200);
    const updated = officerSurveyCopySchema.parse(await (await officer.session.get(staffCopyPath, { headers })).json());
    expect(updated.surveys.some(({ id }) => id === surveyId)).toBe(false);
    expect((await submitReport(farmer.session, farmer.id, submission)).status).toBe(200);
    const late = await submitReport(farmer.session, farmer.id, { ...submission, id: randomUUID() });
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ code: "SURVEY_DRAFT_REJECTED" });
    expect((await progress()).progress).toMatchObject({ verified: 1, healthy: 1 });
  });
});
