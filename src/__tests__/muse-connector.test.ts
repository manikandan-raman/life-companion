import { describe, it, expect } from "vitest";
import { extractBearerToken, isValidApiToken } from "../lib/auth";
import { buildOpenApiSpec } from "../lib/openapi";
import { GET as getOpenApi } from "../app/api/openapi.json/route";

describe("Bearer token auth helpers", () => {
  it("extracts Bearer tokens case-insensitively", () => {
    expect(extractBearerToken("Bearer secret-token-123")).toBe("secret-token-123");
    expect(extractBearerToken("bearer   abc.def.ghi  ")).toBe("abc.def.ghi");
  });

  it("returns null for missing or non-Bearer Authorization headers", () => {
    expect(extractBearerToken(null)).toBeNull();
    expect(extractBearerToken("")).toBeNull();
    expect(extractBearerToken("Basic dXNlcjpwYXNz")).toBeNull();
    expect(extractBearerToken("Bearer ")).toBeNull();
    expect(extractBearerToken("Bearer token with spaces")).toBeNull();
  });

  it("validates API tokens safely against expected secret", () => {
    expect(isValidApiToken("super-secret", "super-secret")).toBe(true);
    expect(isValidApiToken("super-secreX", "super-secret")).toBe(false);
    expect(isValidApiToken("short", "super-secret")).toBe(false);
    expect(isValidApiToken(null, "super-secret")).toBe(false);
    expect(isValidApiToken("super-secret", undefined)).toBe(false);
    expect(isValidApiToken("super-secret", "")).toBe(false);
  });
});

describe("OpenAPI connector specification", () => {
  it("exposes selected finance paths with bearerAuth and omits private routes", () => {
    const spec = buildOpenApiSpec("https://mk-digi.example.com");

    expect(spec.openapi).toBe("3.1.0");
    expect(spec.servers[0]?.url).toBe("https://mk-digi.example.com");
    expect(spec.security).toEqual([{ bearerAuth: [] }]);
    expect(spec.components.securitySchemes.bearerAuth).toEqual(
      expect.objectContaining({ type: "http", scheme: "bearer" })
    );

    const paths = Object.keys(spec.paths);
    expect(paths).toContain("/api/transactions");
    expect(paths).toContain("/api/transactions/grouped");
    expect(paths).toContain("/api/transactions/{id}");
    expect(paths).toContain("/api/accounts");
    expect(paths).toContain("/api/categories");
    expect(paths).toContain("/api/sub-categories");
    expect(paths).toContain("/api/summary");
    expect(paths).toContain("/api/summary/spending-breakdown");
    expect(paths).toContain("/api/budgets");
    expect(paths).toContain("/api/budgets/items/{itemId}/pay");
    expect(paths).toContain("/api/bills");
    expect(paths).toContain("/api/bills/{id}/pay");
    expect(paths).toContain("/api/networth");
    expect(paths).toContain("/api/assets/{id}");
    expect(paths).toContain("/api/liabilities/{id}");

    // Sensitive / non-connector endpoints must remain excluded
    expect(paths.some((p) => p.startsWith("/api/auth/"))).toBe(false);
    expect(paths).not.toContain("/api/cron/keep-alive");
    expect(paths).not.toContain("/api/webhooks/telegram");
    expect(paths).not.toContain("/api/reports");

    // Destructive delete on accounts/assets/liabilities is intentionally omitted
    expect("delete" in spec.paths["/api/accounts/{id}"]).toBe(false);
    expect("delete" in spec.paths["/api/assets/{id}"]).toBe(false);
    expect("delete" in spec.paths["/api/liabilities/{id}"]).toBe(false);
  });

  it("assigns unique operationIds across every exposed operation", () => {
    const spec = buildOpenApiSpec("https://mk-digi.example.com");
    const ids: string[] = [];

    for (const pathItem of Object.values(spec.paths)) {
      for (const operation of Object.values(pathItem)) {
        if (operation && typeof operation === "object" && "operationId" in operation) {
          ids.push(String(operation.operationId));
        }
      }
    }

    expect(ids.length).toBeGreaterThan(20);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("derives server URL from forwarded headers or request URL origin", async () => {
    const directRes = await getOpenApi(new Request("http://localhost:3000/api/openapi.json"));
    expect(directRes.status).toBe(200);
    expect(directRes.headers.get("cache-control")).toBe("no-store");
    const directBody = await directRes.json();
    expect(directBody.servers[0].url).toBe("http://localhost:3000");

    const proxiedRes = await getOpenApi(
      new Request("http://internal/api/openapi.json", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": "finance.example.com",
        },
      })
    );
    const proxiedBody = await proxiedRes.json();
    expect(proxiedBody.servers[0].url).toBe("https://finance.example.com");
  });
});
