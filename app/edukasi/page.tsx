import type { Metadata } from "next";
import { Suspense } from "react";
import { EducationContent } from "./education-content";
import { EducationLoading } from "./education-frame";

export const metadata: Metadata = { title: "Edukasi tanaman · VECTOR" };

export default function EducationPage({ searchParams }: PageProps<"/edukasi">) {
  return (
    <Suspense fallback={<EducationLoading />}>
      <EducationContent searchParams={searchParams} />
    </Suspense>
  );
}
