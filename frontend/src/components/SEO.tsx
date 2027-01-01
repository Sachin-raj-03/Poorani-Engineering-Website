import { useEffect } from "react";
import { DEFAULT_OG_IMAGE, SITE_NAME } from "@/seo/seoConfig";

export interface SEOProps {
  title: string;
  description: string;
  canonicalUrl?: string;
  robots?: string;
  ogType?: "website" | "article";
  ogImage?: string;
  structuredData?: Record<string, unknown> | null;
  localBusinessSchema?: Record<string, unknown> | null;
}

const MANAGED_OG_PROPERTIES = [
  "og:type",
  "og:site_name",
  "og:title",
  "og:description",
  "og:url",
  "og:image",
] as const;

const MANAGED_TWITTER_NAMES = [
  "twitter:card",
  "twitter:title",
  "twitter:description",
  "twitter:image",
] as const;

function removeAllMatching(selector: string) {
  document.head.querySelectorAll(selector).forEach((el) => el.remove());
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelectorAll(selector);
  for (let i = 1; i < existing.length; i++) {
    existing[i].remove();
  }
  const el =
    (existing[0] as HTMLMetaElement | undefined) ?? document.createElement("meta");
  el.setAttribute(attr, key);
  el.setAttribute("content", content);
  if (!existing[0]) {
    document.head.appendChild(el);
  }
}

function upsertCanonical(href?: string) {
  const existing = document.head.querySelectorAll('link[rel="canonical"]');
  if (!href) {
    existing.forEach((el) => el.remove());
    return;
  }
  for (let i = 1; i < existing.length; i++) {
    existing[i].remove();
  }
  const el =
    (existing[0] as HTMLLinkElement | undefined) ?? document.createElement("link");
  el.setAttribute("rel", "canonical");
  el.setAttribute("href", href);
  if (!existing[0]) {
    document.head.appendChild(el);
  }
}

function upsertJsonLd(id: string, data: Record<string, unknown> | null | undefined) {
  const selector = `script[data-seo-jsonld="${id}"]`;
  const existing = document.head.querySelectorAll(selector);
  for (let i = 1; i < existing.length; i++) {
    existing[i].remove();
  }

  if (!data) {
    existing[0]?.remove();
    return;
  }

  const script =
    (existing[0] as HTMLScriptElement | undefined) ?? document.createElement("script");
  script.setAttribute("type", "application/ld+json");
  script.setAttribute("data-seo-jsonld", id);
  script.textContent = JSON.stringify(data);
  if (!existing[0]) {
    document.head.appendChild(script);
  }
}

export function SEO({
  title,
  description,
  canonicalUrl,
  robots = "index, follow",
  ogType = "website",
  ogImage = DEFAULT_OG_IMAGE,
  structuredData = null,
  localBusinessSchema = null,
}: SEOProps) {
  useEffect(() => {
    const isNoIndex = robots.toLowerCase().includes("noindex");

    document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta("name", "robots", robots);

    upsertCanonical(canonicalUrl);

    if (canonicalUrl && !isNoIndex) {
      upsertMeta("property", "og:type", ogType);
      upsertMeta("property", "og:site_name", SITE_NAME);
      upsertMeta("property", "og:title", title);
      upsertMeta("property", "og:description", description);
      upsertMeta("property", "og:url", canonicalUrl);
      upsertMeta("property", "og:image", ogImage);

      upsertMeta("name", "twitter:card", "summary_large_image");
      upsertMeta("name", "twitter:title", title);
      upsertMeta("name", "twitter:description", description);
      upsertMeta("name", "twitter:image", ogImage);
    } else {
      MANAGED_OG_PROPERTIES.forEach((prop) =>
        removeAllMatching(`meta[property="${prop}"]`)
      );
      MANAGED_TWITTER_NAMES.forEach((name) =>
        removeAllMatching(`meta[name="${name}"]`)
      );
    }

    // Lifecycle-manage LocalBusiness JSON-LD:
    // - Present (exactly once) on homepage and About page
    // - Removed on /admin and all other pages (and cleanly restored when navigating back)
    upsertJsonLd("local-business", isNoIndex ? null : localBusinessSchema);

    // Lifecycle-manage page-specific dynamic JSON-LD (e.g. BreadcrumbList)
    upsertJsonLd("dynamic", isNoIndex ? null : structuredData);

    return () => {
      removeAllMatching('script[data-seo-jsonld="dynamic"]');
    };
  }, [
    title,
    description,
    canonicalUrl,
    robots,
    ogType,
    ogImage,
    structuredData,
    localBusinessSchema,
  ]);

  return null;
}
