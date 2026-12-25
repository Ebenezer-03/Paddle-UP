import type { MetadataRoute } from "next";
import { SITE } from "@/components/site/seo";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dev/", "/room/", "/auction"] }, sitemap: `${SITE}/sitemap.xml` };
}
