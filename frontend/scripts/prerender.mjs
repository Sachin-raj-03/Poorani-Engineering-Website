import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const publicDir = path.join(rootDir, "public");
const seoDataPath = path.join(rootDir, "src", "seo", "seoData.json");

const seoData = JSON.parse(fs.readFileSync(seoDataPath, "utf-8"));
const templateHtml = fs.readFileSync(path.join(distDir, "index.html"), "utf-8");

const INVALID_SEGMENT_CHARS = /[<>:"/\\|?*\x00-\x1f]/;

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function assertSafePathSegment(segment) {
  if (!segment || segment === "." || segment === ".." || INVALID_SEGMENT_CHARS.test(segment)) {
    throw new Error(`Unsafe category directory segment for cross-platform build: ${JSON.stringify(segment)}`);
  }
}

function buildSitemapXml() {
  const { siteUrl, staticPages, categories } = seoData;
  const urls = [];
  const seen = new Set();

  const pushUnique = (loc, changefreq, priority, images = []) => {
    if (loc.includes("/admin")) {
      throw new Error(`Refusing to include admin URL in sitemap: ${loc}`);
    }
    if (seen.has(loc)) {
      throw new Error(`Duplicate URL detected in sitemap: ${loc}`);
    }
    seen.add(loc);
    urls.push({ loc, changefreq, priority, images });
  };

  for (const key of ["home", "about", "privacy", "terms"]) {
    const page = staticPages[key];
    if (!page || page.robots !== "index, follow") continue;
    const pageImages = key === "home" ? [`${siteUrl}/landing_page.jpeg`] : [];
    pushUnique(`${siteUrl}${page.path}`, page.changefreq, page.priority, pageImages);
  }

  for (const [name, info] of Object.entries(categories)) {
    const pageImages = info.cardImage ? [`${siteUrl}${info.cardImage}`] : [];
    pushUnique(
      `${siteUrl}/explore/${encodeURIComponent(name)}`,
      "monthly",
      "0.7",
      pageImages
    );
  }

  const body = urls
    .map((u) => {
      const imageXml = u.images
        .map(
          (imgLoc) => `    <image:image>
      <image:loc>${escapeXml(imgLoc)}</image:loc>
    </image:image>`
        )
        .join("\n");
      return `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>${imageXml ? `\n${imageXml}` : ""}
  </url>`;
    })
    .join("\n");

  return {
    xml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`,
    count: urls.length,
    imageCount: urls.reduce((sum, u) => sum + u.images.length, 0),
  };
}

function buildHeadHtml(baseHtml, options) {
  const {
    title,
    description,
    robots,
    canonicalUrl,
    ogType = "website",
    ogImage = seoData.defaultOgImage,
    jsonLdBlocks = [],
    rootFallbackHtml = "",
    keepHeroPreload = false,
  } = options;

  let html = baseHtml;

  // Replace title using a function so `$` sequences in titles stay literal
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(title)}</title>`);

  // Strip homepage hero preload on subpages so they do not waste bandwidth
  if (!keepHeroPreload) {
    html = html.replace(/\s*<link[^>]*data-seo-preload=["']hero["'][^>]*\/?>\s*/gi, "\n");
  }

  // Strip all managed meta/canonical/OG/Twitter/JSON-LD tags so none are duplicated or leaked
  html = html.replace(/\s*<meta\s+name=["'](description|robots|keywords|twitter:[^"']+)["'][^>]*\/?>\s*/gi, "\n");
  html = html.replace(/\s*<meta\s+property=["']og:[^"']+["'][^>]*\/?>\s*/gi, "\n");
  html = html.replace(/\s*<link\s+rel=["']canonical["'][^>]*\/?>\s*/gi, "\n");
  html = html.replace(/\s*<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>\s*/gi, "\n");

  const tags = [
    `    <meta name="description" content="${escapeHtml(description)}" />`,
    `    <meta name="robots" content="${escapeHtml(robots)}" />`,
  ];

  const isNoIndex = robots.toLowerCase().includes("noindex");
  if (canonicalUrl && !isNoIndex) {
    tags.push(`    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    tags.push(`    <meta property="og:type" content="${escapeHtml(ogType)}" />`);
    tags.push(`    <meta property="og:site_name" content="${escapeHtml(seoData.siteName)}" />`);
    tags.push(`    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`);
    tags.push(`    <meta property="og:title" content="${escapeHtml(title)}" />`);
    tags.push(`    <meta property="og:description" content="${escapeHtml(description)}" />`);
    tags.push(`    <meta property="og:image" content="${escapeHtml(ogImage)}" />`);
    tags.push(`    <meta name="twitter:card" content="summary_large_image" />`);
    tags.push(`    <meta name="twitter:title" content="${escapeHtml(title)}" />`);
    tags.push(`    <meta name="twitter:description" content="${escapeHtml(description)}" />`);
    tags.push(`    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />`);
  }

  if (!isNoIndex) {
    for (const block of jsonLdBlocks) {
      const attr = block.id ? ` data-seo-jsonld="${escapeHtml(block.id)}"` : "";
      tags.push(
        `    <script type="application/ld+json"${attr}>${JSON.stringify(block.data)}</script>`
      );
    }
  }

  html = html.replace("</head>", () => `${tags.join("\n")}\n  </head>`);

  // Replace empty #root with semantic fallback HTML (React 19 createRoot replaces it on boot)
  html = html.replace('<div id="root"></div>', () => `<div id="root">${rootFallbackHtml}</div>`);

  return html;
}

function writeRouteHtml(segments, html) {
  for (const seg of segments) {
    assertSafePathSegment(seg);
  }
  const outDir = segments.length > 0 ? path.join(distDir, ...segments) : distDir;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), html, "utf-8");
}

// 1. Regenerate sitemap.xml (single source of truth, no hardcoded lastmod)
const { xml: sitemapXml, count: sitemapCount, imageCount } = buildSitemapXml();
fs.writeFileSync(path.join(publicDir, "sitemap.xml"), sitemapXml, "utf-8");
fs.writeFileSync(path.join(distDir, "sitemap.xml"), sitemapXml, "utf-8");

const businessAddress = seoData.localBusinessSchema.address;
const contactFooterHtml = `<footer><p>${escapeHtml(seoData.siteName)} — ${escapeHtml(
  businessAddress.streetAddress
)}, ${escapeHtml(businessAddress.addressLocality)} - ${escapeHtml(
  businessAddress.postalCode
)}, ${escapeHtml(businessAddress.addressRegion)}</p><p>Phone: <a href="tel:+919384543135">+91 93845 43135</a>, <a href="tel:+917708844441">+91 77088 44441</a> | Email: <a href="mailto:pooranieng01@gmail.com">pooranieng01@gmail.com</a></p></footer>`;

// 2. Homepage (/)
const categoryLinksHtml = Object.entries(seoData.categories)
  .map(([name, info]) => {
    const label = info.h1 || name;
    const imgHtml = info.cardImage
      ? `<img src="${escapeHtml(info.cardImage)}" alt="${escapeHtml(
          `${label} manufactured by Poorani Engineering in Salem`
        )}" loading="lazy" decoding="async" />`
      : "";
    return `<li><a href="/explore/${encodeURIComponent(name)}">${imgHtml}<span>${escapeHtml(
      name
    )}</span></a></li>`;
  })
  .join("");

const homeHeroFallbackImg = `<img src="/landing_page_white.webp" alt="Poorani Engineering stainless steel equipment manufacturing in Salem" width="1600" height="914" />`;

const homePage = seoData.staticPages.home;
writeRouteHtml(
  [],
  buildHeadHtml(templateHtml, {
    title: homePage.title,
    description: homePage.description,
    robots: homePage.robots,
    canonicalUrl: `${seoData.siteUrl}/`,
    keepHeroPreload: true,
    jsonLdBlocks: [{ id: "local-business", data: seoData.localBusinessSchema }],
    rootFallbackHtml: `<main>${homeHeroFallbackImg}<h1>${escapeHtml(homePage.heading)}</h1><p>${escapeHtml(
      homePage.description
    )}</p><section><h2>Our Products</h2><nav aria-label="Product Categories"><ul>${categoryLinksHtml}</ul></nav></section><nav aria-label="Company"><p><a href="/about">About Us</a> | <a href="/privacy">Privacy Policy</a> | <a href="/terms">Terms and Conditions</a></p></nav></main>${contactFooterHtml}`,
  })
);

// 3. Static public pages (/about, /privacy, /terms)
for (const key of ["about", "privacy", "terms"]) {
  const page = seoData.staticPages[key];
  const canonicalUrl = `${seoData.siteUrl}${page.path}`;
  const slug = page.path.replace(/^\/+/, "");
  writeRouteHtml(
    [slug],
    buildHeadHtml(templateHtml, {
      title: page.title,
      description: page.description,
      robots: page.robots,
      canonicalUrl,
      jsonLdBlocks:
        key === "about"
          ? [{ id: "local-business", data: seoData.localBusinessSchema }]
          : [],
      rootFallbackHtml: `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${escapeHtml(
        page.heading
      )}</nav><h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(
        page.description
      )}</p><p><a href="/">Back to Home</a></p></main>${contactFooterHtml}`,
    })
  );
}

// 4. Dynamic category pages (/explore/:categoryName)
let categoryCount = 0;
for (const [name, info] of Object.entries(seoData.categories)) {
  const displayH1 = info.h1 || name;
  const canonicalUrl = `${seoData.siteUrl}/explore/${encodeURIComponent(name)}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${seoData.siteUrl}/` },
      { "@type": "ListItem", position: 2, name: displayH1, item: canonicalUrl },
    ],
  };

  const relatedLinksHtml = (info.related || [])
    .filter((rel) => Boolean(seoData.categories[rel]))
    .map(
      (rel) =>
        `<li><a href="/explore/${encodeURIComponent(rel)}">${escapeHtml(rel)}</a></li>`
    )
    .join("");

  const categoryImageHtml = info.cardImage
    ? `<figure><img src="${escapeHtml(info.cardImage)}" alt="${escapeHtml(
        `${displayH1} manufactured by Poorani Engineering in Salem`
      )}" /></figure>`
    : "";

  // Write to decoded directory name (Vercel serves /explore/Display%20counter from this folder)
  writeRouteHtml(
    ["explore", name],
    buildHeadHtml(templateHtml, {
      title: info.title,
      description: info.description,
      robots: "index, follow",
      canonicalUrl,
      jsonLdBlocks: [{ id: "breadcrumb", data: breadcrumbSchema }],
      rootFallbackHtml: `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / ${escapeHtml(
        displayH1
      )}</nav><h1>${escapeHtml(displayH1)}</h1>${categoryImageHtml}<section><h2>Category Overview</h2><p>${escapeHtml(
        info.description
      )}</p></section>${
        relatedLinksHtml
          ? `<section><h2>Related Categories</h2><ul>${relatedLinksHtml}</ul></section>`
          : ""
      }<p><a href="/">View All Product Categories</a></p></main>${contactFooterHtml}`,
    })
  );
  categoryCount++;
}

// 5. Admin route (/admin) - strictly noindex, nofollow, no canonical, no OG/Twitter, no schema
const adminPage = seoData.staticPages.admin;
writeRouteHtml(
  ["admin"],
  buildHeadHtml(templateHtml, {
    title: adminPage.title,
    description: adminPage.description,
    robots: adminPage.robots,
    canonicalUrl: undefined,
    jsonLdBlocks: [],
    rootFallbackHtml: "",
  })
);

console.log(
  `Prerendered ${3 + 1 + categoryCount} public routes + /admin (noindex) and generated sitemap.xml (${sitemapCount} URLs, ${imageCount} images).`
);
