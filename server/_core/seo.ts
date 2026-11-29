import type { Express } from "express";

const origin = "https://www.wellcometochina.com";
const brand = "Wellcome to China";

// Keep the first sitemap limited to stable public pages. CMS itineraries and
// experiences should be added only after their publication and content review.
const pages = new Map<string, { title: string; description: string }>([
  ["/", {
    title: `Private China Tours & Tailor-Made Travel | ${brand}`,
    description: "Plan a tailor-made trip to China for your family, as a couple or with a private group. Explore destinations, local experiences and sample itineraries.",
  }],
  ["/about", {
    title: `About ${brand} | Tailor-Made China Travel`,
    description: "Meet the team behind Wellcome to China and learn about our approach to planning tailor-made journeys for international visitors.",
  }],
  ["/destinations", {
    title: `China Travel Destinations | ${brand}`,
    description: "Explore destinations in China and find local experiences and itinerary ideas for your private trip.",
  }],
  ["/experiences", {
    title: `Local Travel Experiences in China | ${brand}`,
    description: "Explore ideas for cultural, nature and local-life experiences to include in a tailor-made trip to China.",
  }],
  ["/ways-to-travel", {
    title: `Family, Cultural & Business Travel in China | ${brand}`,
    description: "Explore different ways to travel in China, from family trips and cultural experiences to business visits.",
  }],
  ["/make-an-enquiry", {
    title: `Enquire About a Private Trip to China | ${brand}`,
    description: "Tell us about your travel dates, group and interests to start planning a tailor-made trip to China.",
  }],
]);

const urlFor = (pathname: string) => `${origin}${pathname}`;
const normalize = (pathname: string) => pathname.split("?", 1)[0].replace(/\/+$/, "") || "/";
export const hasSeoPage = (pathname: string) => pages.has(normalize(pathname));
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]!);

export function renderSeoHtml(html: string, pathname: string) {
  const route = normalize(pathname);
  const page = pages.get(route);
  if (!page) return html;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const canonical = urlFor(route);
  const identity = route === "/" ? `<script type="application/ld+json" data-wct-seo>${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${origin}/#organization`, name: brand, url: urlFor("/") },
      { "@type": "WebSite", "@id": `${origin}/#website`, name: brand, url: urlFor("/"), inLanguage: "en", publisher: { "@id": `${origin}/#organization` } },
    ],
  })}</script>` : "";

  return html.replace(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i, (_match, open: string, head: string, close: string) => {
    const clean = head
      .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
      .replace(/<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/gi, "")
      .replace(/<meta\b(?=[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:(?:type|site_name|title|description|url))["'])[^>]*>/gi, "")
      .replace(/<script type="application\/ld\+json" data-wct-seo>[^<]*<\/script>/gi, "");
    return `${open}${clean}
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${brand}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonical}" />
    ${identity}
    ${close}`;
  });
}

const nonPublic = /^\/(?:admin|api|template|experience-preview)(?:\/|$)|^\/ways-to-travel\/preview(?:\/|$)|^\/(?:font-showcase|404)\/?$/i;

export function registerSeoRoutes(app: Express) {
  app.get("/robots.txt", (_req, res) => {
    // Public content is equally accessible to ordinary and AI search crawlers.
    // Do not disallow noindex routes here: crawlers must see their header.
    res.type("text/plain").send(`User-agent: *\nDisallow:\n\nSitemap: ${urlFor("/sitemap.xml")}\n`);
  });
  app.get("/sitemap.xml", (_req, res) => {
    const urls = Array.from(pages.keys(), route => `  <url><loc>${escapeHtml(urlFor(route))}</loc></url>`).join("\n");
    res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  });
  app.use((req, res, next) => {
    if (nonPublic.test(req.path)) res.set("X-Robots-Tag", "noindex");
    next();
  });
}
