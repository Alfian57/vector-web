import type { AccountRole } from "@/lib/domain";

export const homePath = "/";
export const radarPath = "/radar";
export const radarReportsPath = `${radarPath}/reports`;
export const radarPlotsPath = `${radarPath}/plots`;
export const officerPath = "/ppl";
export const officerReportsPath = `${officerPath}/reports`;
export const officerSurveysPath = `${officerPath}/surveys`;
export const officerFollowUpsPath = `${officerPath}/follow-ups`;
export const officerFollowUpDialogPath = (dialog: "broadcast" | "follow-up") =>
  `${officerFollowUpsPath}?dialog=${dialog}`;
export const officerAidPath = `${officerPath}/aid-allocations`;
export const officerAidCreateDialogPath = () => `${officerAidPath}?dialog=create`;
export const adminPath = "/admin";
export const adminAccountsPath = `${adminPath}/accounts`;
export const adminEducationPath = `${adminPath}/education`;
export const adminLogsPath = `${adminPath}/logs`;
export const profilePath = "/profil";
export const educationPath = "/edukasi";
export const offlineLibraryPath = "/offline";
export const signInPath = "/masuk";
export const whatsappLinkPath = `${signInPath}?mode=link`;
export const officerRequiredPath = `${radarPath}?notice=ppl-required`;
export const adminRequiredPath = `${radarPath}?notice=admin-required`;
export const accountUnavailablePath = `${signInPath}?notice=account-unavailable`;

export const educationArticlePath = (slug: string) => `${educationPath}/${encodeURIComponent(slug)}`;
export const offlineEducationPath = (slug?: string) => `${offlineLibraryPath}?view=education${slug ? `&article=${encodeURIComponent(slug)}` : ""}`;
export const offlineSurveysPath = (id?: string) => `${offlineLibraryPath}?view=ppl${id ? `&survey=${encodeURIComponent(id)}` : ""}`;
export const radarCreateReportHash = "#buat-laporan";
export const radarReportQueueHash = "#antrean-perangkat";
export const radarReportQueuePath = `${radarReportsPath}?dialog=queue`;
export const radarCreateReportPath = (plotId?: string) =>
  `${radarReportsPath}?dialog=create${plotId ? `&plot=${encodeURIComponent(plotId)}` : ""}`;
export const radarClusterReportPath = (alertId: string) =>
  `${radarReportsPath}?dialog=create&alertId=${encodeURIComponent(alertId)}`;
export const radarSurveyReportPath = (surveyId: string) =>
  `${radarReportsPath}?dialog=create&surveyId=${encodeURIComponent(surveyId)}`;
export const radarClarificationPath = (reportId: string) =>
  `${radarReportsPath}?dialog=clarify&reportId=${encodeURIComponent(reportId)}`;
export const officerSurveyPath = (id: string) => `${officerSurveysPath}/${encodeURIComponent(id)}`;
export function officerSurveyCreatePath(districtId: string, crop: string, finding: string) {
  return `${officerSurveysPath}?${new URLSearchParams({ dialog: "create", districtId, crop, finding })}`;
}
export const officerReportPath = (id: string) => `${officerReportsPath}/${encodeURIComponent(id)}`;
export const officerReportCorrectPath = (id: string) => `${officerReportPath(id)}/correct`;
export const officerAllocationPath = (id: string) => `${officerAidPath}/${encodeURIComponent(id)}`;
export const adminAccountManagePath = (id: string) => `${adminAccountsPath}?manage=${encodeURIComponent(id)}`;
export const adminArticleEditPath = (id: string) => `${adminEducationPath}?edit=${encodeURIComponent(id)}`;

export function isRouteWithin(pathname: string, parent: string) {
  return pathname === parent || pathname.startsWith(`${parent}/`);
}

const radarScreens = {
  radar: radarPath,
  reports: radarReportsPath,
  plots: radarPlotsPath,
} as const;

export type RadarSection = keyof typeof radarScreens;
export type RadarScreen = { section: RadarSection };

export function radarSectionPath(section: RadarSection) {
  return radarScreens[section];
}

const uuidSegment = "[\\da-fA-F]{8}(?:-[\\da-fA-F]{4}){3}-[\\da-fA-F]{12}";
const legacyRadarEditPattern = new RegExp(`^${radarReportsPath}/(${uuidSegment})/edit$`);
const accountIdPattern = /^\w[\w-]*$/;

export function isAccountRouteId(id: string) {
  return accountIdPattern.test(id);
}

export function radarScreen(pathname: string): RadarScreen | undefined {
  const section = (Object.keys(radarScreens) as RadarSection[]).find((key) => radarScreens[key] === pathname);
  return section ? { section } : undefined;
}

export function signInFor(destination: string) {
  return `${signInPath}?next=${encodeURIComponent(destination)}`;
}

export function dashboardForRole(role: AccountRole) {
  return role === "admin" ? adminPath : role === "officer" ? officerPath : radarPath;
}

const dashboardPaths = new Set([
  officerPath,
  officerReportsPath,
  officerSurveysPath,
  officerFollowUpsPath,
  officerAidPath,
  adminPath,
  adminAccountsPath,
  adminEducationPath,
  adminLogsPath,
  profilePath,
]);

const dashboardDetails = [
  `${officerReportsPath}/${uuidSegment}(?:/correct)?`,
  `${officerAidPath}/${uuidSegment}`,
  `${officerSurveysPath}/${uuidSegment}`,
];
const dashboardDetailPattern = new RegExp(`^(?:${dashboardDetails.join("|")})$`);

export function dashboardReturnPath(value: string | null, role?: AccountRole): string | undefined {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\r\n\t]/.test(value)) return undefined;
  const hashIndex = value.indexOf("#");
  const destination = hashIndex < 0 ? value : value.slice(0, hashIndex);
  const queryIndex = destination.indexOf("?");
  const rawPathname = queryIndex < 0 ? destination : destination.slice(0, queryIndex);
  let pathname = rawPathname;
  let query = queryIndex < 0 ? "" : destination.slice(queryIndex + 1);
  if (hashIndex >= 0) {
    const hash = value.slice(hashIndex);
    if (pathname !== radarReportsPath || (hash !== radarCreateReportHash && hash !== radarReportQueueHash))
      return undefined;
    const params = new URLSearchParams(query);
    params.set("dialog", hash === radarCreateReportHash ? "create" : "queue");
    params.delete("reportId");
    query = params.toString();
  }
  const legacyEdit = legacyRadarEditPattern.exec(pathname);
  if (legacyEdit) {
    const params = new URLSearchParams(query);
    pathname = radarReportsPath;
    params.set("dialog", "edit");
    params.set("reportId", legacyEdit[1]);
    query = params.toString();
  }
  if (pathname === radarPath && query) {
    const params = new URLSearchParams(query);
    const legacyView = params.get("view");
    if (legacyView === "reports" || legacyView === "create") pathname = radarReportsPath;
    else if (legacyView === "plots") pathname = radarPlotsPath;
    params.delete("view");
    query = params.toString();
  }
  if (pathname === adminEducationPath && query) {
    const params = new URLSearchParams(query);
    const legacyArticle = params.get("article");
    if (legacyArticle && !params.has("edit")) params.set("edit", legacyArticle);
    params.delete("article");
    query = params.toString();
  }
  const radarPage = radarScreen(pathname);
  const officerPage =
    isRouteWithin(pathname, officerPath) && (dashboardPaths.has(pathname) || dashboardDetailPattern.test(pathname));
  const adminPage = isRouteWithin(pathname, adminPath) && dashboardPaths.has(pathname);
  if (!radarPage && !dashboardPaths.has(pathname) && !dashboardDetailPattern.test(pathname)) return undefined;
  if (
    (role === "farmer" && (officerPage || adminPage)) ||
    (role === "officer" && (radarPage || adminPage)) ||
    (role === "admin" && (radarPage || officerPage))
  )
    return undefined;
  return `${pathname}${query ? `?${query}` : ""}`;
}
