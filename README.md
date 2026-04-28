## SEO Meta Inspector (Chrome / Edge extension)

Popup extension to fetch a page URL and list SEO-relevant metadata fields found in the HTML:

- `title`
- `meta[name=description|robots|keywords|viewport|author|generator|theme-color]`
- Open Graph: `meta[property^=og:]`
- Twitter cards: `meta[name^=twitter:]`
- All `meta[property]` (non-og)
- Links: all `link[rel]` (including icons)
- Hreflang: `link[rel=alternate][hreflang]`
- Structured data: `script[type="application/ld+json"]` (JSON-LD)

### How to install (Load unpacked)

1. Open `edge://extensions` (Edge) or `chrome://extensions` (Chrome)
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the folder `seo-meta-extension/`

### How to use

- Click the extension icon.
- Either:
  - **Analyze current tab** (uses the active tab URL), or
  - Enter a URL and click **Fetch this URL**
- Click **Copy JSON** to copy the full extracted payload.

### Notes / limitations

- Some sites may block automated fetching or require auth; in that case the fetch may fail (HTTP 403/401/CORS-like behavior).
- This inspects the **server-delivered HTML** for the URL. For SPAs that inject meta tags at runtime, results may differ from what the browser DOM shows after JS execution.

