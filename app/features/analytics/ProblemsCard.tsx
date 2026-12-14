import { useState } from "react";
import { Link } from "react-router";
import { IconTile, Meter } from "../../components/ui";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import type { CachedIssueSummary } from "../../lib/feed/types";
import { arrowNav } from "../../components/a11y";
import { GOOGLE_CONNECT_ENABLED } from "../../lib/flags";

type Tab = "error" | "warning" | "google";

/**
 * Problems ranked by how many variants they hit: our errors (Google rejects these), warnings
 * (accepted but rank lower) and, once connected, Google's own Merchant Center issues.
 */
export function ProblemsCard({ issues, total }: { issues: CachedIssueSummary[]; total: number }) {
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity !== "error");
  const [tab, setTab] = useState<Tab>(errors.length ? "error" : "warning");
  const list = (tab === "error" ? errors : warnings).slice(0, 5);
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "error", label: "Errors", count: errors.length },
    { value: "warning", label: "Warnings", count: warnings.length },
    ...(GOOGLE_CONNECT_ENABLED ? [{ value: "google" as const, label: "From Google" }] : []),
  ];

  return (
    <div className="fs-an-card">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="alert-triangle" tone="warning" />
          <span>
            <s-text type="strong">Top problems</s-text>
            <span className="fs-an-card__sub">Fix the top ones first for the biggest win</span>
          </span>
        </span>
        <div className="fs-segmented" role="tablist" tabIndex={-1} onKeyDown={arrowNav} aria-label="Problem type">
          {tabs.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}>
              {t.label}
              {t.count !== undefined && <span className="fs-an-count">{t.count}</span>}
            </button>
          ))}
        </div>
      </div>

      {tab === "google" ? (
        <div className="fs-an-locked">
          <IconTile icon="lock" tone="info" />
          <span className="fs-an-locked__text">
            <s-text type="strong">Connect Google to see this</s-text>
            <s-text color="subdued">Merchant Center&apos;s own issues per country, with affected products.</s-text>
          </span>
          <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
            Connect Google
          </s-button>
        </div>
      ) : list.length === 0 ? (
        <div className="fs-an-locked">
          <IconTile icon="check-circle" tone="success" />
          <span className="fs-an-locked__text">
            <s-text type="strong">{tab === "error" ? "No errors" : "No warnings"}</s-text>
            <s-text color="subdued">Every variant passes these checks.</s-text>
          </span>
        </div>
      ) : (
        <div className="fs-list">
          {list.map((issue) => {
            const tone = issue.severity === "error" ? "critical" : "warning";
            const percent = total ? Math.round((issue.count / total) * 100) : 0;
            return (
              <Link key={issue.code} to={`/app/products?issue=${issue.code}`} className="fs-row">
                <span className="fs-row__body">
                  <s-text type="strong">{issue.message}</s-text>
                  <Meter percent={percent} tone={tone} />
                </span>
                <span className="fs-row__meta">
                  {issue.count.toLocaleString("en-US")} · {percent}%
                </span>
                <span className="fs-row__chevron">
                  <s-icon type="chevron-right" />
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
