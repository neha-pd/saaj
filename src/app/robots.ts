import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/cart", "/wishlist", "/admin", "/checkout", "/order", "/upload", "/dashboard", "/api"] },
    sitemap: `${site.url}/sitemap.xml`,
  };
}

// Generated once at build time (required for the static GitHub Pages export).
export const dynamic = "force-static";
