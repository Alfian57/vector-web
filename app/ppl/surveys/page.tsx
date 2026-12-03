import { officerSurveysPath } from "@/lib/routes";
import { OfficerPageBoundary, recordOfficerPage } from "../protected-dashboard";
import { SurveyList } from "./survey-list";

async function SurveyContent() {
  await recordOfficerPage(officerSurveysPath);
  return <SurveyList />;
}

export default function OfficerSurveysPage() {
  return (
    <OfficerPageBoundary>
      <SurveyContent />
    </OfficerPageBoundary>
  );
}
