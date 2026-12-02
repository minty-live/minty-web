/**
 * The legal documents as JSON (`/api/legal/<kind>/<version>`): what the Legal centre and the Terms
 * panel read. Called in-process - the route is static and has no other state.
 */

import { describe, expect, it } from "vitest";

import { GET, generateStaticParams } from "./route";

async function get(kind: string, version: string) {
  const response = await GET(new Request(`http://test/api/legal/${kind}/${version}`), {
    params: Promise.resolve({ kind, version }),
  });
  return { status: response.status, body: await response.json() };
}

describe("/api/legal/<kind>/<version>", () => {
  it("builds a page for every kind and version, and current", () => {
    const params = generateStaticParams();
    expect(params).toContainEqual({ kind: "beta-transition", version: "2026-11-28" });
    expect(params).toContainEqual({ kind: "beta-transition", version: "current" });
    expect(params).toContainEqual({ kind: "terms", version: "current" });
  });

  it("serves the Beta Transition Terms by name and as current (T&C rework slice 5)", async () => {
    for (const version of ["2026-11-28", "current"]) {
      const { status, body } = await get("beta-transition", version);
      expect(status).toBe(200);
      expect(body.kind).toBe("beta-transition");
      expect(body.version).toBe("2026-11-28");
      expect(body.sha256).toBe("29c84922fc9a87d1c2b0427d550e27c02483ec25399b8a486984fa2705e648fe");
      expect(body.is_pinned).toBe(true);
      expect(body.effective_date).toBeNull();
      expect(body.html).toContain("<h1>MINTY | BETA TRANSITION TERMS</h1>");
    }
  });

  it("404s a version or kind it does not hold", async () => {
    expect((await get("beta-transition", "beta-1")).status).toBe(404);
    expect((await get("beta_transition", "current")).status).toBe(404);
  });
});
