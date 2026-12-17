/**
 * Google product statuses (Merchant API v1 products) turned into what the admin shows. Pure, so
 * the Products and Analytics screens and tests can use it without a database.
 */

export type GoogleStatus = "approved" | "warnings" | "pending" | "disapproved";

export const GOOGLE_STATUS_LABELS: Record<GoogleStatus | "missing", string> = {
  approved: "Approved",
  warnings: "Approved with warnings",
  pending: "Pending",
  disapproved: "Disapproved",
  missing: "Not in Google yet",
};

export interface GoogleIssue {
  code: string;
  /** DISAPPROVED, DEMOTED or NOT_IMPACTED. */
  severity: string;
  description: string;
  detail?: string;
  attribute?: string;
  documentation?: string;
  countries?: string[];
}

export interface GoogleProductStatus {
  status: GoogleStatus;
  issues: GoogleIssue[];
}

/** Statuses by Google offer id (our feed item id). */
export type GoogleStatuses = Record<string, GoogleProductStatus>;

export interface ApiProduct {
  offerId?: string;
  productStatus?: {
    destinationStatuses?: { approvedCountries?: string[]; pendingCountries?: string[]; disapprovedCountries?: string[] }[];
    itemLevelIssues?: {
      code?: string;
      severity?: string;
      description?: string;
      detail?: string;
      attribute?: string;
      documentation?: string;
      applicableCountries?: string[];
    }[];
  };
}

/** One product's overall status from its per-destination country lists and issues. */
export function statusOf(p: ApiProduct["productStatus"]): GoogleProductStatus {
  const dest = p?.destinationStatuses ?? [];
  const approved = dest.some((d) => d.approvedCountries?.length);
  const disapproved = dest.some((d) => d.disapprovedCountries?.length);
  const seen = new Set<string>();
  const issues: GoogleIssue[] = [];
  for (const i of p?.itemLevelIssues ?? []) {
    const key = `${i.code}|${i.attribute ?? ""}`;
    if (!i.code || seen.has(key)) continue;
    seen.add(key);
    issues.push({
      code: i.code,
      severity: i.severity ?? "NOT_IMPACTED",
      description: i.description ?? i.code,
      ...(i.detail ? { detail: i.detail } : {}),
      ...(i.attribute ? { attribute: i.attribute } : {}),
      ...(i.documentation ? { documentation: i.documentation } : {}),
      ...(i.applicableCountries?.length ? { countries: i.applicableCountries } : {}),
    });
  }
  const status: GoogleStatus = approved
    ? issues.length || disapproved
      ? "warnings"
      : "approved"
    : disapproved
      ? "disapproved"
      : "pending";
  return { status, issues };
}

export interface GoogleIssueSummary {
  code: string;
  description: string;
  severity: string;
  documentation?: string;
  /** Products with this issue. */
  count: number;
}

/** Google's issues ranked by how many products they hit (disapproving ones first). */
export function summarizeGoogleIssues(statuses: GoogleStatuses): GoogleIssueSummary[] {
  const byCode = new Map<string, GoogleIssueSummary>();
  for (const s of Object.values(statuses)) {
    for (const i of s.issues) {
      const hit = byCode.get(i.code);
      if (hit) hit.count++;
      else byCode.set(i.code, { code: i.code, description: i.description, severity: i.severity, documentation: i.documentation, count: 1 });
    }
  }
  const rank = (sev: string) => (sev === "DISAPPROVED" ? 0 : sev === "DEMOTED" ? 1 : 2);
  return [...byCode.values()].sort((a, b) => rank(a.severity) - rank(b.severity) || b.count - a.count);
}
