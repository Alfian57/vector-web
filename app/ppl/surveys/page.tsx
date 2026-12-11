import { officerSurveysPath } from "@/lib/routes";
import { OfficerPageBoundary, recordOfficerPage } from "../protected-dashboard";
import { SurveyList } from "./survey-list";

async function SurveyContent() {
  const account = await recordOfficerPage(officerSurveysPath);
  return <SurveyList ownerId={account.id} />;
}

export default function OfficerSurveysPage() {
  return (
    <OfficerPageBoundary>
      <SurveyContent />
    </OfficerPageBoundary>
  );
}
