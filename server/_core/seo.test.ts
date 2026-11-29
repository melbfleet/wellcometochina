import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerSeoRoutes, renderSeoHtml } from "./seo";

const host = "https://www.wellcometochina.com";
const template = `<!doctype html><html><head><title>Default</title>
  <meta name="description" content="Old description" />
  <link href="https://wellcometochina.com/" rel="canonical" />
  <link rel="icon" href="/favicon.ico" /></head><body><div id="root"></div></body></html>`;

describe("public SEO metadata", () => {
  it("returns a single normalized canonical and an English search snippet", () => {
    const html = renderSeoHtml(template, "/destinations/?utm_source=example");
    expect(html).toContain(`<link rel="canonical" href="${host}/destinations" />`);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain("China Travel Destinations | Wellcome to China");
    expect(html).toContain('rel="icon"');
    expect(html).not.toContain("Default");
  });

  it("provides verifiable brand identity on the homepage and can refresh it without duplicates", () => {
    const html = renderSeoHtml(renderSeoHtml(template, "/"), "/");
    const schemas = [...html.matchAll(/<script type="application\/ld\+json" data-wct-seo>([^<]+)<\/script>/g)];
    expect(schemas).toHaveLength(1);
    expect(JSON.parse(schemas[0][1])["@graph"][0]).toMatchObject({
      "@type": "Organization", name: "Wellcome to China", url: `${host}/`,
    });
    expect(html).toContain("Tours &amp; Tailor-Made Travel");
  });

  it("preserves the HTML on unreviewed or missing routes", () => {
    expect(renderSeoHtml(template, "/itinerary/example")).toBe(template);
    expect(renderSeoHtml(template, "/not-found")).toBe(template);
  });
});

describe("crawler endpoints", () => {
  let server: Server | undefined;
  let base: string;

  beforeAll(async () => {
    const app = express();
    registerSeoRoutes(app);
    app.use((_req, res) => res.type("html").send(template));
    const listener = app.listen(0, "127.0.0.1");
    server = listener;
    await new Promise<void>((resolve, reject) => {
      listener.once("listening", resolve);
      listener.once("error", reject);
    });
    const address = listener.address();
    if (!address || typeof address === "string") throw new Error("Expected a local server port");
    base = `http://127.0.0.1:${address.port}`;
  });

  afterAll(() => new Promise<void>((resolve, reject) => {
    if (!server?.listening) return resolve();
    server.close(error => error ? reject(error) : resolve());
  }));

  it("serves real crawler files before the HTML fallback", async () => {
    const robots = await fetch(`${base}/robots.txt`);
    expect(robots.headers.get("content-type")).toContain("text/plain");
    expect(await robots.text()).toBe(`User-agent: *\nDisallow:\n\nSitemap: ${host}/sitemap.xml\n`);
    const sitemap = await fetch(`${base}/sitemap.xml`);
    expect(sitemap.headers.get("content-type")).toContain("application/xml");
    const xml = await sitemap.text();
    expect(xml).toContain(`<loc>${host}/</loc>`);
    expect(xml).toContain(`<loc>${host}/destinations</loc>`);
    expect(xml).not.toMatch(/\/admin|\/preview|\/template|\/itinerary\//);
  });

  it("sends noindex for internal and preview URLs, but not public pages", async () => {
    for (const path of ["/admin/", "/api/test", "/template/city", "/experience-preview/foo", "/ways-to-travel/preview/foo", "/font-showcase"]) {
      expect((await fetch(`${base}${path}`)).headers.get("x-robots-tag")).toBe("noindex");
    }
    expect((await fetch(`${base}/destinations`)).headers.get("x-robots-tag")).toBeNull();
  });
});
