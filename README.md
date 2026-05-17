# KASPA LLM Dashboard

> Static dashboard for evaluating a RAG Chatbot built on the KASPA Pharmaceutical Employee Handbook (SD-HR-01). Reads evaluation results directly from a public Google Sheet via the gviz CSV endpoint — no server, no auth, just open the page.

[![Tests](https://github.com/kaspapharmait/kaspa-llm-dashboard/actions/workflows/test.yml/badge.svg)](https://github.com/kaspapharmait/kaspa-llm-dashboard/actions/workflows/test.yml)
[![Deploy](https://github.com/kaspapharmait/kaspa-llm-dashboard/actions/workflows/deploy.yml/badge.svg)](https://github.com/kaspapharmait/kaspa-llm-dashboard/actions/workflows/deploy.yml)

Live: https://kaspapharmait.github.io/kaspa-llm-dashboard/

---

## What's inside

| File | Purpose |
|------|---------|
| `index.html` | Landing portal with links to dashboard and chat |
| `dashboard.html` | LLM Evaluation Dashboard (Histogram, Per-Question Bar with mean line, Metrics Comparison with error bars) |
| `chat.html` | RAG Chatbot UI (embeds n8n `@n8n/chat` widget) |
| `tests/dashboard.spec.js` | Playwright end-to-end tests |
| `.github/workflows/` | CI/CD pipelines — auto-deploy to Pages + run tests on PR |
| `scripts/generate-sri.sh` | Helper to compute Subresource Integrity hashes for CDN scripts |

## Architecture

```
┌─────────────────┐                  ┌──────────────────┐
│   n8n           │   Evaluation     │  Google Sheet    │
│   Pipeline      ├─────────────────▶│  (eval results)  │
│   (Import +     │                  └────────┬─────────┘
│    Chatbot +    │                           │
│    Evaluation)  │                           │ gviz CSV
└─────────────────┘                           │ (public read)
                                              ▼
                                    ┌──────────────────┐
                                    │  GitHub Pages    │
                                    │  dashboard.html  │
                                    │  (Chart.js viz)  │
                                    └──────────────────┘
```

The dashboard is **purely static** — no backend. Data is fetched from Google Sheet on each page load using:

```
https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?tqx=out:csv&sheet={SHEET_NAME}
```

This means the Sheet **must be shared as "Anyone with the link → Viewer"** for the dashboard to load data.

## Local Development

### Prerequisites

- Python 3 (for `http.server`)
- Node.js 20+ (for tests and lint)
- Modern browser (Chrome/Edge/Firefox)

### Run locally

```bash
# Clone
git clone https://github.com/kaspapharmait/kaspa-llm-dashboard.git
cd kaspa-llm-dashboard

# Serve (Python built-in HTTP server — avoids file:// CORS issues with Google Sheet)
npm run serve
# OR directly:
python3 -m http.server 8000

# Open
open http://localhost:8000
```

> **Why a local server?** Opening `dashboard.html` directly via `file://` will cause CORS errors when fetching the Google Sheet. The browser refuses cross-origin requests from local files. Running through `http://localhost` solves this.

### Configuration

Edit `dashboard.html` near line 849:

```javascript
const SHEET_ID   = '1hGK6cxoouNlbSbEHQU6LKx_xtfzGHbfw4lX1JdA4Qck';
const SHEET_NAME = 'ชีต1';
```

Edit `chat.html` near line 475:

```javascript
const N8N_WEBHOOK_URL = 'http://localhost:5678/webhook/.../chat';
```

## Testing

End-to-end tests use [Playwright](https://playwright.dev). They start a local Python server, open the dashboard, and verify:

- Landing page navigates to dashboard and chat
- Header, status bar, and all 3 chart canvases mount
- Chart.js library loads successfully
- Data fetches from Google Sheet within 15 seconds
- Total Records counter > 0
- Evaluation table renders rows
- Histogram canvas has non-empty pixels (= actually drew)
- All three Figure captions populate
- CSP meta tag, X-Content-Type-Options nosniff present
- No application console errors
- Accessibility: exactly one `<h1>`, `html[lang="th"]`

### Run tests

```bash
# Install Playwright (first time)
npm install
npx playwright install --with-deps chromium

# Run all tests (headless)
npm test

# Open Playwright UI (interactive, recommended for development)
npm run test:ui

# Run with visible browser
npm run test:headed

# Open last HTML report
npm run test:report
```

## CI/CD

Two GitHub Actions workflows run automatically:

### `test.yml` — runs on every PR + push to main

- **Playwright E2E** — Chromium tests against real Google Sheet
- **Security audit** — `npm audit` + checks for CSP / X-Content-Type-Options headers in HTML
- Uploads test report and traces on failure

### `deploy.yml` — runs on push to main only

- **Validate** — `html-validate` checks all HTML
- **Deploy** — Uploads site to GitHub Pages

### Enabling GitHub Pages (one-time setup)

1. Push this repo to GitHub
2. Go to **Settings → Pages**
3. Under **Build and deployment → Source**, select **GitHub Actions**
4. The next push to `main` will deploy automatically

## Security

### What's hardened

- **Content-Security-Policy** meta tag on `dashboard.html` and `chat.html` — restricts script/style sources to `self` + explicitly-allowed CDNs (jsdelivr, Google Fonts)
- **X-Content-Type-Options: nosniff** — prevents MIME-sniffing
- **Referrer-Policy: strict-origin-when-cross-origin** — leaks minimal info to external resources
- **frame-ancestors 'none'** — prevents clickjacking via iframe embedding
- **HTTPS only** — GitHub Pages serves over TLS by default
- **No secrets in client code** — the Sheet ID is public read-only by design
- **Dependabot security alerts** — GitHub auto-monitors `package.json`

### To strengthen further

1. **Add SRI hashes** for CDN scripts. Run:
   ```bash
   npm run generate-sri
   ```
   Paste the resulting `integrity="sha384-…"` attribute into the `<script>` tag.

2. **Self-host Chart.js** — drop `chart.umd.min.js` into the repo and serve same-origin. Removes the jsdelivr dependency entirely.

3. **Lock the Sheet to specific viewers** — if results contain PII or trade secrets, switch from "Anyone with the link" to authenticated access. This requires moving to a server-side proxy (e.g., n8n webhook that returns Sheet data).

4. **Add rate-limiting in front of the chat webhook** — n8n's `Rate Limit` node or Cloudflare rules.

## Project Structure (recap)

```
kaspa-llm-dashboard/
├── .github/
│   └── workflows/
│       ├── deploy.yml          # Auto-deploy to Pages
│       └── test.yml            # Playwright + security audit on PR
├── scripts/
│   └── generate-sri.sh         # Compute SRI hashes for CDN scripts
├── tests/
│   └── dashboard.spec.js       # E2E test suite
├── .gitignore
├── chat.html                   # RAG Chatbot UI (n8n widget)
├── dashboard.html              # LLM Evaluation Dashboard (Chart.js)
├── index.html                  # Landing portal
├── package.json                # npm scripts + Playwright dev dep
├── playwright.config.js        # Test config (webServer + reporters)
└── README.md
```

## Roadmap / Future Improvements

- [ ] Add SRI hashes for all CDN resources (script in `scripts/`)
- [ ] Self-host Chart.js to eliminate jsdelivr dependency
- [ ] Add Lighthouse CI score regression check
- [ ] Switch to GitHub OIDC instead of static `permissions:` block
- [ ] Add a `data/` folder with snapshot CSVs for offline testing
- [ ] Internationalize UI strings (i18next or custom)

## License

MIT — see `LICENSE` (add one with `gh repo edit --license MIT`)

## Credits

- **n8n** — workflow automation for Import / Chatbot / Evaluation pipelines
- **Supabase pgvector** — vector store for RAG retrieval
- **OpenAI GPT** — LLM for answer generation
- **Chart.js** — visualization library
- **Playwright** — end-to-end testing

---

KASPA Pharmaceutical Co., Ltd. · Data Science Final Project · 2026
