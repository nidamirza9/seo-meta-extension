/**
 * Purpose: Popup controller for fetching and rendering SEO metadata.
 * Author : Senior Automation Engineer
 * Version: 1.0.0
 */

const POPUP_CONSTANTS = Object.freeze({
  FETCH_TIMEOUT_MS: 15000,
  MAX_VALUE_CHARS: 5000,
});

/**
 * @param {string} text
 * @param {number} maxChars
 * @returns {string}
 */
function truncate(text, maxChars) {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function toDisplayValue(value) {
  if (value == null) return "";
  if (typeof value === "string") return truncate(value, POPUP_CONSTANTS.MAX_VALUE_CHARS);
  try {
    return truncate(JSON.stringify(value, null, 2), POPUP_CONSTANTS.MAX_VALUE_CHARS);
  } catch {
    return "[unserializable]";
  }
}

/**
 * @param {string} url
 * @returns {Promise<string>}
 */
async function fetchHtml(url) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), POPUP_CONSTANTS.FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "Accept": "text/html,application/xhtml+xml",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

/**
 * @returns {Promise<{tabId: number, url: string}>}
 */
async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || typeof tab.id !== "number") throw new Error("No active tab found.");
  const url = tab.url || "";
  if (!url) throw new Error("Active tab has no URL.");
  return { tabId: tab.id, url };
}

/**
 * @param {string} message
 */
function setStatus(message) {
  const el = document.getElementById("status");
  if (el) el.textContent = message;
}

/**
 * @param {string} message
 */
function renderError(message) {
  const resultsEl = document.getElementById("results");
  if (!resultsEl) return;
  resultsEl.innerHTML = `<div class="error">${escapeHtml(message)}</div>`;
}

/**
 * @param {string} input
 * @returns {string}
 */
function escapeHtml(input) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/**
 * @param {string} title
 * @param {Array<{key: string, value: string}>} kvs
 * @returns {string}
 */
function renderSection(title, kvs) {
  const items = kvs
    .filter((x) => x.value)
    .map((x) => `<div class="k">${escapeHtml(x.key)}</div><div class="v">${escapeHtml(x.value)}</div>`)
    .join("");

  const count = kvs.filter((x) => x.value).length;
  return `
    <div class="section">
      <div class="sectionTitle">${escapeHtml(title)} <span class="badge">${count}</span></div>
      ${count ? `<div class="kv">${items}</div>` : `<div class="empty">No fields found.</div>`}
    </div>
  `;
}

/**
 * @param {import("./extractor.js").SeoMetaResult | any} result
 */
function renderResults(result) {
  const resultsEl = document.getElementById("results");
  const copyBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById("copyJsonBtn"));
  if (!resultsEl) return;

  const basicKvs = [
    { key: "URL", value: result.url || "" },
    { key: "Title", value: result.title || "" },
    { key: "Canonical", value: result.canonical || "" },
  ];

  const standardMetaKeys = ["description", "robots", "keywords", "viewport", "author", "generator", "theme-color"];
  const standardMetaKvs = standardMetaKeys.map((k) => ({
    key: `meta[name="${k}"]`,
    value: (result.meta?.[k] || []).join("\n"),
  }));

  const ogEntries = Object.entries(result.propertyMeta || {})
    .filter(([k]) => k.startsWith("og:"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ key: `meta[property="${k}"]`, value: (v || []).join("\n") }));

  const twitterEntries = Object.entries(result.meta || {})
    .filter(([k]) => k.startsWith("twitter:"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ key: `meta[name="${k}"]`, value: (v || []).join("\n") }));

  const miscPropertyEntries = Object.entries(result.propertyMeta || {})
    .filter(([k]) => !k.startsWith("og:"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ key: `meta[property="${k}"]`, value: (v || []).join("\n") }));

  const linkEntries = (result.links || []).map((l) => ({
    key: `link[rel="${l.rel}"]`,
    value: `${l.href}${l.sizes ? `\nsizes=${l.sizes}` : ""}${l.type ? `\ntype=${l.type}` : ""}`,
  }));

  const hreflangEntries = (result.hreflang || []).map((l) => ({
    key: `hreflang=${l.hreflang || ""}`,
    value: l.href || "",
  }));

  const structuredDataEntries = (result.structuredData || []).map((s, idx) => ({
    key: `JSON-LD #${idx + 1}${s.parseError ? " (parse error)" : ""}`,
    value: s.parseError ? `${s.parseError}\n\n${toDisplayValue(s.json)}` : toDisplayValue(s.json),
  }));

  resultsEl.innerHTML = [
    renderSection("Basic", basicKvs),
    renderSection("Standard SEO meta tags", standardMetaKvs),
    renderSection("Open Graph (og:*)", ogEntries),
    renderSection("Twitter cards (twitter:*)", twitterEntries),
    renderSection("Other meta[property]", miscPropertyEntries),
    renderSection("Links (all rel=*)", linkEntries),
    renderSection("Hreflang (alternate)", hreflangEntries),
    renderSection("Structured data (JSON-LD)", structuredDataEntries),
  ].join("");

  if (copyBtn) copyBtn.disabled = false;
  globalThis.__lastSeoMetaResult = result;
}

/**
 * @param {string} url
 */
async function analyzeUrl(url) {
  const normalized = globalThis.SeoMetaExtractor.normalizeUrl(url);
  if (!normalized) throw new Error("Please provide a URL.");

  setStatus("Fetching HTML…");
  const html = await fetchHtml(normalized);
  setStatus("Parsing metadata…");
  const result = globalThis.SeoMetaExtractor.extractSeoMetaFromHtml(html, normalized);
  setStatus("Done.");
  renderResults(result);
}

async function analyzeCurrentTab() {
  const { url } = await getActiveTab();
  const normalized = globalThis.SeoMetaExtractor.normalizeUrl(url);
  if (!normalized) throw new Error("Active tab URL is not valid.");

  setStatus("Fetching current tab HTML…");
  const html = await fetchHtml(normalized);
  setStatus("Parsing metadata…");
  const result = globalThis.SeoMetaExtractor.extractSeoMetaFromHtml(html, normalized);
  setStatus("Done.");
  renderResults(result);
}

async function copyJson() {
  const data = globalThis.__lastSeoMetaResult;
  if (!data) return;
  const text = JSON.stringify(data, null, 2);
  await navigator.clipboard.writeText(text);
  setStatus("Copied JSON.");
}

document.addEventListener("DOMContentLoaded", async () => {
  /** @type {HTMLInputElement | null} */
  const urlInput = document.getElementById("urlInput");
  const analyzeTabBtn = document.getElementById("analyzeTabBtn");
  const fetchUrlBtn = document.getElementById("fetchUrlBtn");
  const copyJsonBtn = document.getElementById("copyJsonBtn");

  if (copyJsonBtn instanceof HTMLButtonElement) copyJsonBtn.disabled = true;

  try {
    const { url } = await getActiveTab();
    if (urlInput) urlInput.value = url;
  } catch {
    // Ignore: not all popup contexts have a tab URL (e.g., extension page).
  }

  analyzeTabBtn?.addEventListener("click", async () => {
    if (copyJsonBtn instanceof HTMLButtonElement) copyJsonBtn.disabled = true;
    setStatus("");
    try {
      await analyzeCurrentTab();
    } catch (e) {
      setStatus("");
      renderError(e instanceof Error ? e.message : "Failed to analyze current tab.");
    }
  });

  fetchUrlBtn?.addEventListener("click", async () => {
    if (copyJsonBtn instanceof HTMLButtonElement) copyJsonBtn.disabled = true;
    setStatus("");
    try {
      await analyzeUrl(urlInput?.value || "");
    } catch (e) {
      setStatus("");
      renderError(e instanceof Error ? e.message : "Failed to fetch this URL.");
    }
  });

  copyJsonBtn?.addEventListener("click", async () => {
    try {
      await copyJson();
    } catch (e) {
      setStatus("");
      renderError(e instanceof Error ? e.message : "Failed to copy JSON.");
    }
  });
});

