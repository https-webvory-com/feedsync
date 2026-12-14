import type { ReactNode } from "react";

/** "Included in the X plan" banner with a link to Plans, shown above a feature the plan doesn't include. */
export function PlanNote({ plan, what }: { plan: string; what: string }) {
  return (
    <s-banner tone="info" heading={`${what}: ${plan} plan and up`}>
      You can look around and set it up; it starts working when you upgrade.
      <s-button slot="secondary-actions" href="/app/plans">
        See plans
      </s-button>
    </s-banner>
  );
}

/** Wraps a settings page: the page as is, with a PlanNote above it when the plan doesn't include it. */
export function Gated({ ok, plan, what, children }: { ok: boolean; plan: string; what: string; children: ReactNode }) {
  if (ok) return <>{children}</>;
  return (
    <div className="fs-settings-form">
      <PlanNote plan={plan} what={what} />
      {children}
    </div>
  );
}
