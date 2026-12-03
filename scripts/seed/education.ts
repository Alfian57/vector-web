import { readFile } from "node:fs/promises";
import { Prisma } from "../../generated/prisma/client";
import type { DatabaseTransaction } from "../../lib/server/db";
import { optimizeEducationImage } from "../../lib/server/education-media";
import { administrator, ago, demoId } from "./shared";
import { educationArticles } from "./education-materials";

export { educationArticles } from "./education-materials";

export async function prepareEducationThumbnails() {
  return new Map(
    await Promise.all(
      educationArticles.map(async (article) => {
        const input = await readFile(
          new URL("../../public/education/thumbnails/" + article.thumbnail + ".webp", import.meta.url),
        );
        const image = await optimizeEducationImage(
          new File([Uint8Array.from(input)], article.thumbnail + ".webp", { type: "image/webp" }),
        );
        return [article.id, image] as const;
      }),
    ),
  );
}

type EducationThumbnails = Awaited<ReturnType<typeof prepareEducationThumbnails>>;

export async function seedEducation(client: DatabaseTransaction, thumbnails: EducationThumbnails) {
  const seeded = [];
  for (const [index, article] of educationArticles.entries()) {
    const image = thumbnails.get(article.id);
    if (!image) throw new Error("Thumbnail materi belum disiapkan.");
    const existing = await client.educationArticle.findUnique({ where: { slug: article.slug }, select: { id: true } });
    if (existing && existing.id !== article.id) {
      throw new Error("Slug materi demo dipakai artikel lain. Artikel tersebut tidak diubah.");
    }
    const values = {
      title: article.title,
      category: article.category,
      summary: article.summary,
      content: article.content as Prisma.InputJsonValue,
      status: article.status ?? "published",
      authorId: administrator.id,
      publishedAt: article.status === "draft" ? null : ago(72 + index),
      updatedAt: ago(0),
    };
    const existingArticle = await client.educationArticle.findUnique({
      where: { id: article.id },
      select: { id: true },
    });
    if (!existingArticle) {
      const row = await client.educationArticle.create({ data: { id: article.id, slug: article.slug, ...values } });
      const thumbnailId = demoId(1701 + index);
      const imageValues = { ...image, image: Uint8Array.from(image.image), articleId: row.id };
      await client.educationImage.create({ data: { id: thumbnailId, ...imageValues } });
      await client.educationArticle.update({ where: { id: row.id }, data: { thumbnailImageId: thumbnailId } });
    }
    seeded.push({ id: article.id, draft: article.status === "draft" });
  }
  await client.activityLog.createMany({
    data: seeded.map((article, index) => ({
      id: demoId(index < 3 ? 401 + index : 410 + index),
      kind: "audit",
      category: "education",
      action: "education.article.seeded",
      actorId: administrator.id,
      actorRole: "admin",
      targetType: "education_article",
      targetId: article.id,
      summary: article.draft
        ? "Draf panduan zona pantau dibuat untuk demo."
        : "Materi edukasi demo dengan thumbnail disiapkan untuk VECTOR.",
      createdAt: ago(article.draft ? 2 : 72 - index),
    })),
    skipDuplicates: true,
  });
  await client.activityLog.createMany({
    data: [
      {
        id: demoId(404),
        kind: "audit",
        category: "account",
        action: "account.demo.seeded",
        actorId: administrator.id,
        actorRole: "admin",
        targetType: "user",
        targetId: administrator.id,
        summary: "Akun demo Admin disiapkan untuk pengelolaan VECTOR.",
        createdAt: ago(72),
      },
    ],
    skipDuplicates: true,
  });
}
