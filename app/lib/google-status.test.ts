import { describe, expect, it } from "vitest";
import { statusOf, summarizeGoogleIssues } from "./google-status";

describe("statusOf", () => {
  it("approved when approved somewhere with no issues", () => {
    expect(statusOf({ destinationStatuses: [{ approvedCountries: ["US"] }] }).status).toBe("approved");
  });

  it("approved with warnings when approved but Google lists issues or a country disapproves", () => {
    expect(
      statusOf({
        destinationStatuses: [{ approvedCountries: ["US"] }],
        itemLevelIssues: [{ code: "missing_gtin", severity: "NOT_IMPACTED", description: "Missing GTIN" }],
      }).status,
    ).toBe("warnings");
    expect(statusOf({ destinationStatuses: [{ approvedCountries: ["US"], disapprovedCountries: ["DE"] }] }).status).toBe(
      "warnings",
    );
  });

  it("disapproved when nowhere approved, pending otherwise", () => {
    expect(statusOf({ destinationStatuses: [{ disapprovedCountries: ["US"] }] }).status).toBe("disapproved");
    expect(statusOf({ destinationStatuses: [{ pendingCountries: ["US"] }] }).status).toBe("pending");
    expect(statusOf(undefined).status).toBe("pending");
  });

  it("keeps one copy of an issue per code and attribute", () => {
    const s = statusOf({
      itemLevelIssues: [
        { code: "x", attribute: "gtin", reportingContext: "SHOPPING_ADS" },
        { code: "x", attribute: "gtin", reportingContext: "FREE_LISTINGS" },
        { code: "x", attribute: "mpn" },
      ] as never,
    });
    expect(s.issues).toHaveLength(2);
  });
});

describe("summarizeGoogleIssues", () => {
  it("counts products per issue, disapproving first", () => {
    const out = summarizeGoogleIssues({
      a: { status: "warnings", issues: [{ code: "w", severity: "NOT_IMPACTED", description: "W" }] },
      b: { status: "warnings", issues: [{ code: "w", severity: "NOT_IMPACTED", description: "W" }] },
      c: { status: "disapproved", issues: [{ code: "d", severity: "DISAPPROVED", description: "D" }] },
    });
    expect(out.map((i) => [i.code, i.count])).toEqual([
      ["d", 1],
      ["w", 2],
    ]);
  });
});
