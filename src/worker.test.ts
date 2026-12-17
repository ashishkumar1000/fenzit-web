import { describe, expect, it } from "bun:test";
import worker from "./worker";

type AssetHandler = (url: string) => Response;

function fakeEnv(handler: AssetHandler) {
  return {
    ASSETS: {
      fetch: async (input: Request | URL | string): Promise<Response> => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        return handler(url);
      },
    },
  };
}

const SHELL =
  '<!doctype html><meta name="robots" content="noindex"><title>Console · Fenzit</title>';

function consoleEnv() {
  return fakeEnv((url) => {
    if (url.endsWith("/admin")) {
      return new Response(SHELL, { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response("missing", { status: 404 });
  });
}

function documentAt(path: string): Request {
  // `sec-fetch-dest` is a forbidden header name, so it cannot be set on a
  // constructed Request; the browser also sends Accept: text/html.
  return new Request(`https://fenzit.com${path}`, {
    headers: { accept: "text/html,application/xhtml+xml" },
  });
}

describe("fenzit-web worker", () => {
  for (const path of [
    "/admin/company/jobs/abc",
    "/admin/company/employees/user-1",
    "/admin/company/employees/import/batch-1",
    "/admin/company/employees/user-1?tab=jobs",
  ]) {
    it(`serves ${path} as the 200 noindex shell`, async () => {
      const response = await worker.fetch(documentAt(path), consoleEnv());

      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain("Console · Fenzit");
      expect(body).toContain('name="robots" content="noindex"');
      expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    });
  }

  it("lets a missing console asset stay a 404", async () => {
    const request = new Request("https://fenzit.com/admin/chunk.js");
    const response = await worker.fetch(request, consoleEnv());

    expect(response.status).toBe(404);
  });

  it("lets a non-console 404 stay a 404", async () => {
    const env = fakeEnv(() => new Response("missing", { status: 404 }));
    const response = await worker.fetch(new Request("https://fenzit.com/nope"), env);

    expect(response.status).toBe(404);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("serves the CSP report endpoint without touching assets", async () => {
    const env = fakeEnv(() => {
      throw new Error("assets must not be read for a report");
    });
    const response = await worker.fetch(
      new Request("https://fenzit.com/csp-report", {
        method: "POST",
        body: JSON.stringify({ "csp-report": { "document-uri": "https://fenzit.com/" } }),
      }),
      env,
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Reporting-Endpoints")).toContain("/csp-report");
  });

  it("returns a headered 503 when the asset store fails", async () => {
    const env = fakeEnv(() => {
      throw new Error("asset store down");
    });
    const response = await worker.fetch(new Request("https://fenzit.com/pricing"), env);

    expect(response.status).toBe(503);
    expect(response.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });

  it("adds the security headers to a normal asset response", async () => {
    const env = fakeEnv(() => new Response("ok", { status: 200 }));
    const response = await worker.fetch(new Request("https://fenzit.com/pricing"), env);

    expect(response.status).toBe(200);
    expect(response.headers.get("Strict-Transport-Security")).toContain("max-age=");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("Permissions-Policy")).toContain("camera=()");
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toContain(
      "https://*.r2.cloudflarestorage.com",
    );
  });
});

describe("fenzit-web worker: unreadable CSP report", () => {
  it("still answers 204 with headers when the report body cannot be read", async () => {
    const env = fakeEnv(() => {
      throw new Error("assets must not be read for a report");
    });
    const request = new Request("https://fenzit.com/csp-report", { method: "POST" });
    Object.defineProperty(request, "text", {
      value: () => Promise.reject(new Error("unreadable")),
    });
    const response = await worker.fetch(request, env);

    expect(response.status).toBe(204);
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
  });
});
