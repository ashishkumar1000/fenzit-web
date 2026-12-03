/**
 * Cloudflare Worker entry for the fenzit-web static assets.
 *
 * Two jobs the static host cannot do on its own:
 *  - serve every console URL with a 200 app shell, including parameterised
 *    deep links (`/admin/company/jobs/:jobId`) that have no file in `dist`
 *    (audit F-003);
 *  - add the security headers the static responses were missing (audit F-004).
 *
 * Wrangler runs this first for every request (`assets.run_worker_first`), then
 * this script asks the ASSETS binding for the file, so HTML handling and the
 * 404 page keep their configured behaviour.
 */

interface Env {
  ASSETS: { fetch(input: Request | URL | string): Promise<Response> };
}

const ADMIN_PREFIX = "/admin";
const CSP_REPORT_PATH = "/csp-report";

// HSTS is scoped to this host for now; add includeSubDomains only once every
// subdomain is confirmed HTTPS.
const SECURITY_HEADERS: Record<string, string> = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  // Presigned avatars and job photos come from R2, and the API can serve
  // images directly; allow both before this policy is enforced.
  "Reporting-Endpoints": `csp="${CSP_REPORT_PATH}"`,
  // Phase 1: report-only. Violations go to /csp-report, which logs them in the
  // Worker, so enforcement can be based on evidence rather than guesswork. The
  // inline styles are the prerender's inlined entry CSS; tighten to nonces
  // before enforcing. frame-ancestors is inert in report-only, so
  // X-Frame-Options is the header that actually blocks framing today.
  "Content-Security-Policy-Report-Only": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://api.fenzit.com https://*.r2.cloudflarestorage.com",
    "font-src 'self'",
    "connect-src 'self' https://api.fenzit.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "report-to csp",
    `report-uri ${CSP_REPORT_PATH}`,
  ].join("; "),
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function collectCspReport(request: Request): Promise<Response> {
  try {
    const report = await request.text();
    // Worker logs are the collector for phase 1. Bound the line so a hostile
    // body cannot flood the log.
    console.warn("csp-report", report.slice(0, 4000));
  } catch {
    // A malformed report is not worth a failure response.
  }
  return withSecurityHeaders(new Response(null, { status: 204 }));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === CSP_REPORT_PATH) {
      return collectCspReport(request);
    }

    let response: Response;
    try {
      response = await env.ASSETS.fetch(request);
    } catch {
      // A binding or asset-store failure must still carry the security headers.
      return withSecurityHeaders(new Response("Service unavailable", { status: 503 }));
    }

    // A console *document* with no static shell gets the /admin shell with a
    // 200 (and its noindex tag), instead of the 404 page. A missing JS/JSON
    // asset under /admin must stay a 404, never become HTML.
    const isConsole = url.pathname === ADMIN_PREFIX || url.pathname.startsWith(`${ADMIN_PREFIX}/`);
    // Navigation vs asset: `sec-fetch-dest` is the precise signal, and a
    // browser's document request also accepts HTML. Check both so a missing
    // header never turns a JS/JSON 404 into an HTML 200.
    const wantsDocument =
      request.headers.get("sec-fetch-dest") === "document" ||
      (request.headers.get("accept") ?? "").includes("text/html");
    if (isConsole && wantsDocument && response.status === 404) {
      const shell = await env.ASSETS.fetch(new URL(ADMIN_PREFIX, url));
      if (shell.ok) {
        response = new Response(shell.body, { status: 200, headers: shell.headers });
      }
    }

    return withSecurityHeaders(response);
  },
};
