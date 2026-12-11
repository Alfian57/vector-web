import type { JSONContent } from "@tiptap/core";
import { educationArticleSchema } from "../api-contracts";
import { apiData } from "../client";
import { educationImageId, educationImageSources, educationImageTypes } from "../education-images";
import { prepareOfflineLibrary } from "./offline-library";
import { offlineDb } from "./storage";

export async function saveOfflineArticle(slug: string) {
  const [article] = await Promise.all([
    apiData(`education/${encodeURIComponent(slug)}`, educationArticleSchema, { credentials: "omit" }),
    prepareOfflineLibrary(),
  ]);
  if (article.slug !== slug || article.status !== "published") throw new Error("Artikel belum tersedia.");
  const sources = new Set(educationImageSources(article.content as JSONContent));
  if (article.thumbnailSrc) sources.add(article.thumbnailSrc);
  const images = await Promise.all([...sources].map(async (source) => {
    if (!educationImageId(source)) throw new Error("Gambar panduan belum tersedia.");
    const response = await fetch(source, { credentials: "omit", cache: "no-store", redirect: "error" });
    const image = await response.blob();
    if (!response.ok || !educationImageTypes.has(image.type) || !image.size) throw new Error("Gambar panduan belum tersedia.");
    return [source, image] as const;
  }));
  const { education } = offlineDb();
  await offlineDb().transaction("rw", education, async () => {
    const previous = await education.get(slug);
    if (!previous || previous.article.updatedAt <= article.updatedAt) {
      await education.put({ slug, article, images: Object.fromEntries(images) });
    }
  });
}
