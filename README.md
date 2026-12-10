<div align="center">

# fenzit-web

**The public website for Fenzit — field jobs, attendance and leave in one app.**

[![Deploy](https://github.com/ashishkumar1000/fenzit-web/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/ashishkumar1000/fenzit-web/actions/workflows/deploy.yml)
[![Release](https://img.shields.io/github/v/release/ashishkumar1000/fenzit-web?color=1868db)](https://github.com/ashishkumar1000/fenzit-web/releases)
![Bun](https://img.shields.io/badge/runtime-Bun-000000?logo=bun)
![TypeScript](https://img.shields.io/badge/language-TypeScript-3178c6?logo=typescript&logoColor=white)

[![codecov](https://codecov.io/gh/ashishkumar1000/fenzit-web/branch/main/graph/badge.svg)](https://app.codecov.io/gh/ashishkumar1000/fenzit-web)

[**Live site**](https://fenzit.com) · [**Latest release**](https://github.com/ashishkumar1000/fenzit-web/releases/tag/v0.1.0) · [**Quick start**](#quick-start) · [**Scripts**](#scripts)

</div>

---

## How it fits together

```mermaid
flowchart LR
    V[Visitor's browser] --> W[Cloudflare Worker<br/>fenzit.com]
    W --> P[Pre-rendered pages<br/>31 public pages]
    V -- call-back or demo form --> API[fenzit-be API<br/>api.fenzit.com]
    API --> DB[(Supabase<br/>contact_requests)]
```

Pages are built to static HTML at build time, so search engines and AI tools read the full content without running JavaScript.

## Quick start

```sh
bun install
cp .env.example .env.local   # set VITE_API_BASE_URL to the fenzit-be origin
bun run dev
```

> Local API calls need fenzit-be to allow `http://localhost:5173`. Add it to `CORS_ALLOWED_ORIGINS` in fenzit-be's `.env`.

This repo uses **Bun only**. Do not run `npm`, `yarn` or `pnpm`.

## Scripts

| Command                           | What it does                                                            |
| --------------------------------- | ----------------------------------------------------------------------- |
| `bun run dev`                     | Starts the Vite dev server                                              |
| `bun run build`                   | Type-checks, builds, and pre-renders every public page                  |
| `bun run test`                    | Runs the test suite (`bun test`)                                        |
| `bun run test:cov`                | Tests + coverage, writes `coverage/lcov.info`                           |
| `bun run coverage:html`           | Browsable report in `coverage/html` (needs `lcov`: `brew install lcov`) |
| `bun run lint`                    | `bun lint`: import direction, no string `className`, recommended rules  |
| `bun run typecheck`               | TypeScript check, no output                                             |
| `bun run format` / `format:check` | `bun fmt` / `bun fmt --check`                                           |
| `bun run check:styles`            | Every component has its paired `.module.css`                            |
| `bun run check:design-system`     | Design tokens match the locked design system                            |
| `bun run deploy`                  | Build, then `wrangler deploy` (CI runs this on `main`)                  |

## Tests and coverage

The suite runs on every push to `main` inside the deploy workflow. That run shows the totals on its own page and attaches the full HTML report as the **coverage-html** artifact.

```sh
bun run test:cov        # tests + coverage/lcov.info
bun run coverage:html   # browsable report in coverage/html (needs lcov)
open coverage/html/index.html
```

Bun's coverage reports functions and lines; it does not collect branch coverage yet. The [Codecov dashboard](https://app.codecov.io/gh/ashishkumar1000/fenzit-web) tracks the trend once `CODECOV_TOKEN` is added as a repository secret (Codecov requires a token even for public repos). The percentage counts app source only — test files, the harness, theme copies and build scripts are excluded. Bun applies a threshold per file, not to the total, so none is set locally; the ratchet lives in `coverage-baseline.json` instead. `bun run coverage:check` compares `coverage/lcov.info` line counts against it and fails with the delta on a drop, and the deploy workflow raises the file with a bot commit whenever a run improves, so the benchmark only ever moves up. `gh run download <run-id> -n coverage-html` pulls the report from CI, and the full report is also published at **https://ashishkumar1000.github.io/fenzit-web/**.

## Pages and contact requests

| Page           | Purpose                                                     |
| -------------- | ----------------------------------------------------------- |
| `/`            | Home, with **Request a call back** and early-access sign-up |
| `/book-demo`   | **Book a demo** form                                        |
| `/pricing`     | Pricing: 180 days free for every team                       |
| `/data-safety` | How company data is kept separate                           |
| `/partners`    | For installers, service companies and resellers             |

Both forms post to `POST /api/v1/contact-requests` on fenzit-be. The browser checks the input first, and fenzit-be checks it again before saving.

## Search and AI visibility

<details>
<summary><b>Pages, sitemap and crawlers</b></summary>

- `PUBLIC_PAGES` in `src/app/pageMeta.ts` is the single list of public pages. The build writes `sitemap.xml` from it.
- `public/robots.txt` allows search engines and named AI crawlers.
- `public/llms.txt` is a plain-language index of the site for AI tools.
- Meta descriptions must be **25 to 160 characters**.

</details>

<details>
<summary><b>Adding or removing a page</b></summary>

1. Add or remove its `PageMeta` in `PUBLIC_PAGES`.
2. For a use-case page, update the content registry in `src/features/use-case/content/`.
3. Add or remove its `href_matches` entry in the speculation rules in `index.html`.
4. Update `public/llms.txt`.
5. After deploy, submit the new URLs to IndexNow (see below).

The build and tests fail if steps 1 and 3 don't match.

</details>

<details>
<summary><b>Bing and IndexNow</b></summary>

- **Bing Webmaster Tools** is verified with `public/BingSiteAuth.xml`. Keep that file in place.
- **IndexNow** key: `public/3c7da65a76eb496dadb168fe80b707d8.txt`. After a change, POST to `https://api.indexnow.org/indexnow` with `{ host, key, keyLocation, urlList }`. A `202` means accepted.
- **Cloudflare Crawler Hints** is on for the zone. It also signals changes to search engines. It's set in the Cloudflare dashboard, not in this repo.
- **Google Search Console:** verify a Domain property with a DNS TXT record, then submit `https://fenzit.com/sitemap.xml`.

</details>

## Deploy

- Every push to `main` deploys to fenzit.com. Check the build before you push.
- The same Worker also serves `console.fenzit.com`: the console's own host, where `/` redirects to `/admin` by a Cloudflare redirect rule. Both hosts share one deploy.
- The Worker entry is `src/worker.ts`. It adds the security headers and answers a console deep link with the 200 noindex shell when no static file exists. `wrangler.jsonc` wires it with `main`, the `ASSETS` binding and `run_worker_first`.
- The workflow runs in the `Fenzit-web` GitHub environment and needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- It runs on `ubuntu-latest`, which GitHub is moving to Ubuntu 26.04 through November 2026, and uses `actions/checkout@v5`.
- `www.fenzit.com` redirects to the apex with path and query kept.

---

<div align="center">

Built for field teams. See [`CLAUDE.md`](CLAUDE.md) for the rules agents and contributors follow in this repo.

</div>
