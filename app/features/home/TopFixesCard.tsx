import { Link } from "react-router";
import { IconTile, Meter } from "../../components/ui";
import { EmptyState } from "../../components";
import type { CachedIssueSummary } from "../../lib/feed/types";

export interface TopFixesCardProps {
  issues: CachedIssueSummary[];
  itemCount: number;
}

/** The issues affecting the most variants, each a row that opens Products filtered to it. */
export function TopFixesCard({ issues, itemCount }: TopFixesCardProps) {
  return (
    <s-section heading="Top fixes">
      {issues.length === 0 ? (
        <EmptyState heading="Nothing to fix" description="Every variant in your feed passes our checks." />
      ) : (
        <s-stack direction="block" gap="small">
          <s-paragraph color="subdued">Biggest wins first. Click a fix to see the products it affects.</s-paragraph>
          <div className="fs-list">
            {issues.map((issue) => {
              const error = issue.severity === "error";
              const percent = itemCount ? Math.round((issue.count / itemCount) * 100) : 0;
              return (
                <Link key={issue.code} to={`/app/products?issue=${issue.code}`} className="fs-row">
                  <IconTile icon={error ? "alert-circle" : "alert-triangle"} tone={error ? "critical" : "warning"} />
                  <span className="fs-row__body">
                    <s-text type="strong">{issue.message}</s-text>
                    <Meter percent={percent} tone={error ? "critical" : "warning"} />
                  </span>
                  <span className="fs-row__meta">
                    {issue.count.toLocaleString("en-US")} variants · {percent}%
                  </span>
                  <span className="fs-row__chevron">
                    <s-icon type="chevron-right" />
                  </span>
                </Link>
              );
            })}
          </div>
        </s-stack>
      )}
    </s-section>
  );
}
