import { notFound } from "next/navigation";
import { uuid } from "@/lib/domain";
import { officerSurveyPath, officerSurveysPath } from "@/lib/routes";
import { OfficerPageBoundary, recordOfficerPage } from "../../protected-dashboard";
import { SurveyDetail } from "../survey-detail";

async function SurveyContent({ params }: { params: Promise<{ id: string }> }) {
  const parsed = uuid.safeParse((await params).id);
  if (!parsed.success) notFound();
  const id = parsed.data;
  await recordOfficerPage(officerSurveyPath(id), `${officerSurveysPath}/[id]`);
  return <SurveyDetail id={id} />;
}

export default function OfficerSurveyPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <OfficerPageBoundary>
      <SurveyContent params={params} />
    </OfficerPageBoundary>
  );
}
