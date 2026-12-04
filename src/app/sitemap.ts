import type { MetadataRoute } from "next";

import { buildSitemap } from "@/lib/site";
import { getActiveFaculties } from "@/server/faculties";

/** `/` and every active faculty page, from the cached faculty list. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const faculties = await getActiveFaculties();
  return buildSitemap(faculties);
}
