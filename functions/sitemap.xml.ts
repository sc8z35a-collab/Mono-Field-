import type { ApiEnv } from "../server/api";
import { applySecurityHeaders } from "../server/security";

interface PagesContext {
  env: ApiEnv;
}

const STATIC_PATHS = [
  "/",
  "/ranking",
  "/company",
  "/support",
  "/compliance/safety",
  "/compliance/board",
  "/muse",
  "/legal/tokushoho",
  "/legal/terms",
  "/legal/privacy",
  "/legal/returns",
  "/legal/shipping",
  "/legal/security",
  "/legal/accessibility",
];

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function buildSitemapResponse(context: PagesContext, isHead: boolean): Promise<Response> {
  const origin = "https://mono-field.pages.dev";
  let productUrls: Array<{ slug: string; release_date: string }> = [];
  try {
    const res = await context.env.DB.prepare(
      "SELECT COALESCE(slug, id) AS slug, release_date FROM products ORDER BY sort_order ASC"
    ).all<{ slug: string; release_date: string }>();
    productUrls = res.results || [];
  } catch {
    productUrls = [];
  }

  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const entries = [
    ...STATIC_PATHS.map(
      (p) =>
        `  <url><loc>${origin}${p}</loc><lastmod>${today}</lastmod><changefreq>${p === "/" || p === "/ranking" ? "daily" : "weekly"}</changefreq><priority>${p === "/" ? "1.0" : p === "/ranking" ? "0.9" : "0.7"}</priority></url>`
    ),
    ...productUrls.map(
      (prod) =>
        `  <url><loc>${origin}/products/${escapeXml(prod.slug)}</loc><lastmod>${escapeXml(prod.release_date || today)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
  const bytes = new TextEncoder().encode(xml);
  return applySecurityHeaders(
    new Response(isHead ? null : bytes, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=3600",
      },
    })
  );
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return buildSitemapResponse(context, false);
}

export async function onRequestHead(context: PagesContext): Promise<Response> {
  return buildSitemapResponse(context, true);
}
