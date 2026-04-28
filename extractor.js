/**
 * Purpose: Extract SEO-relevant metadata fields from an HTML string.
 * Author : Senior Automation Engineer
 * Version: 1.0.0
 */

/**
 * @typedef {Object} SeoMetaResult
 * @property {string} url
 * @property {string | null} title
 * @property {Record<string, string[]>} meta - meta[name] => values
 * @property {Record<string, string[]>} propertyMeta - meta[property] => values (Open Graph etc.)
 * @property {string | null} canonical
 * @property {{rel: string, href: string, sizes: string | null, type: string | null}[]} links
 * @property {{rel: string, href: string, hreflang: string | null}[]} hreflang
 * @property {{type: string, json: unknown, parseError: string | null}[]} structuredData
 */

const SEO_META_CONSTANTS = Object.freeze({
  JSON_LD_TYPE: "application/ld+json",
});

/**
 * @param {string} input
 * @returns {string}
 */
function normalizeWhitespace(input) {
  return input.replace(/\s+/g, " ").trim();
}

/**
 * @param {string} maybeUrl
 * @returns {string}
 */
function normalizeUrl(maybeUrl) {
  const trimmed = (maybeUrl || "").trim();
  if (!trimmed) return "";
  try {
    return new URL(trimmed).toString();
  } catch {
    return trimmed;
  }
}

/**
 * @param {string} baseUrl
 * @param {string} href
 * @returns {string}
 */
function toAbsoluteUrl(baseUrl, href) {
  const h = (href || "").trim();
  if (!h) return "";
  try {
    return new URL(h, baseUrl).toString();
  } catch {
    return h;
  }
}

/**
 * @param {Document} doc
 * @param {string} baseUrl
 * @returns {SeoMetaResult}
 */
function extractSeoMetaFromDocument(doc, baseUrl) {
  /** @type {Record<string, string[]>} */
  const metaByName = Object.create(null);
  /** @type {Record<string, string[]>} */
  const metaByProperty = Object.create(null);

  const title = doc.querySelector("title")?.textContent ? normalizeWhitespace(doc.querySelector("title").textContent || "") : null;

  const metaNodes = Array.from(doc.querySelectorAll("meta"));
  for (const m of metaNodes) {
    const contentRaw = m.getAttribute("content");
    const content = contentRaw == null ? "" : normalizeWhitespace(contentRaw);
    if (!content) continue;

    const name = m.getAttribute("name");
    if (name) {
      const key = normalizeWhitespace(name).toLowerCase();
      metaByName[key] = metaByName[key] || [];
      metaByName[key].push(content);
    }

    const prop = m.getAttribute("property");
    if (prop) {
      const key = normalizeWhitespace(prop).toLowerCase();
      metaByProperty[key] = metaByProperty[key] || [];
      metaByProperty[key].push(content);
    }
  }

  /** @type {{rel: string, href: string, sizes: string | null, type: string | null}[]} */
  const links = [];
  for (const link of Array.from(doc.querySelectorAll("link"))) {
    const rel = (link.getAttribute("rel") || "").trim();
    const href = (link.getAttribute("href") || "").trim();
    if (!rel || !href) continue;
    links.push({
      rel: rel.toLowerCase(),
      href: toAbsoluteUrl(baseUrl, href),
      sizes: link.getAttribute("sizes"),
      type: link.getAttribute("type"),
    });
  }

  const canonical = (() => {
    const node = doc.querySelector('link[rel="canonical"]');
    const href = node?.getAttribute("href");
    if (!href) return null;
    const abs = toAbsoluteUrl(baseUrl, href);
    return abs || null;
  })();

  /** @type {{rel: string, href: string, hreflang: string | null}[]} */
  const hreflang = [];
  for (const link of Array.from(doc.querySelectorAll('link[rel="alternate"][hreflang]'))) {
    const href = (link.getAttribute("href") || "").trim();
    if (!href) continue;
    hreflang.push({
      rel: "alternate",
      href: toAbsoluteUrl(baseUrl, href),
      hreflang: (link.getAttribute("hreflang") || "").trim() || null,
    });
  }

  /** @type {{type: string, json: unknown, parseError: string | null}[]} */
  const structuredData = [];
  for (const script of Array.from(doc.querySelectorAll(`script[type="${SEO_META_CONSTANTS.JSON_LD_TYPE}"]`))) {
    const raw = (script.textContent || "").trim();
    if (!raw) continue;
    try {
      structuredData.push({ type: "json-ld", json: JSON.parse(raw), parseError: null });
    } catch (e) {
      structuredData.push({
        type: "json-ld",
        json: raw,
        parseError: e instanceof Error ? e.message : "Failed to parse JSON-LD",
      });
    }
  }

  return {
    url: baseUrl,
    title,
    meta: metaByName,
    propertyMeta: metaByProperty,
    canonical,
    links,
    hreflang,
    structuredData,
  };
}

/**
 * @param {string} html
 * @param {string} url
 * @returns {SeoMetaResult}
 */
function extractSeoMetaFromHtml(html, url) {
  const normalizedUrl = normalizeUrl(url);
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  return extractSeoMetaFromDocument(doc, normalizedUrl || url);
}

// Expose to popup.js (MV3 popup page).
globalThis.SeoMetaExtractor = Object.freeze({
  extractSeoMetaFromHtml,
  extractSeoMetaFromDocument,
  normalizeUrl,
});

