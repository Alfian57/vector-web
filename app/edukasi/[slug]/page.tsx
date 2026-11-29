import type { Metadata } from "next";
import { Suspense } from "react";
import { EducationArticleContent } from "./education-article-content";
import { EducationLoading } from "../education-frame";

export const metadata: Metadata = { title: "Panduan tanaman · VECTOR" };

export default function EducationArticlePage({ params }: PageProps<"/edukasi/[slug]">) {
  return (
    <Suspense fallback={<EducationLoading article />}>
      <EducationArticleContent params={params} />
    </Suspense>
  );
}
