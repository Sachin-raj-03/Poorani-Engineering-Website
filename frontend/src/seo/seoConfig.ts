import seoData from "./seoData.json";

export const SITE_URL = seoData.siteUrl;
export const SITE_NAME = seoData.siteName;
export const DEFAULT_OG_IMAGE = seoData.defaultOgImage;
export const LOCAL_BUSINESS_SCHEMA = seoData.localBusinessSchema;
export const STATIC_PAGES_SEO = seoData.staticPages;

export interface CategorySeoEntry {
  h1?: string;
  title: string;
  description: string;
  related: string[];
  cardImage?: string;
}

export const CATEGORY_SEO_MAP = seoData.categories as Record<string, CategorySeoEntry>;

export const VALID_CATEGORY_NAMES = Object.keys(CATEGORY_SEO_MAP);

export function getCanonicalUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalized}`;
}

export function getCategoryCanonicalUrl(categoryName: string): string {
  return `${SITE_URL}/explore/${encodeURIComponent(categoryName)}`;
}

export function getCategorySeo(rawCategoryName: string | undefined): {
  categoryName: string;
  h1: string;
  title: string;
  description: string;
  canonicalUrl: string;
  related: string[];
  cardImage?: string;
} | null {
  if (!rawCategoryName) return null;
  let decoded = rawCategoryName;
  try {
    decoded = decodeURIComponent(rawCategoryName);
  } catch {
    decoded = rawCategoryName;
  }
  const entry = CATEGORY_SEO_MAP[decoded];
  if (!entry) return null;
  return {
    categoryName: decoded,
    h1: entry.h1 || decoded,
    title: entry.title,
    description: entry.description,
    canonicalUrl: getCategoryCanonicalUrl(decoded),
    related: entry.related.filter((name) => Boolean(CATEGORY_SEO_MAP[name])),
    cardImage: entry.cardImage,
  };
}

export function buildBreadcrumbSchema(categoryName: string, canonicalUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${SITE_URL}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: categoryName,
        item: canonicalUrl,
      },
    ],
  };
}

