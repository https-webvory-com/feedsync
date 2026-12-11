import { IconTile } from "./ui";

export const CONNECT_GOOGLE_MODAL_ID = "connect-google-modal";

const BENEFITS: { icon: string; tone: "info" | "success" | "magic" | "warning"; title: string; body: string }[] = [
  { icon: "chart-line", tone: "info", title: "Performance", body: "Impressions, clicks, click-through and conversion rate for every product." },
  { icon: "check-circle", tone: "success", title: "Approval statuses", body: "See which products Google approved, disapproved or is still reviewing." },
  { icon: "alert-triangle", tone: "warning", title: "Merchant Center issues", body: "Google's own errors next to each product, with how to fix them." },
  { icon: "refresh", tone: "magic", title: "Instant updates", body: "Changes reach Google right away instead of on the next scheduled fetch." },
];

/** Explains what connecting Google adds. Open it with commandFor={CONNECT_GOOGLE_MODAL_ID}. */
export function ConnectGoogleModal() {
  return (
    <s-modal id={CONNECT_GOOGLE_MODAL_ID} heading="Connect Google Merchant Center">
      <s-stack direction="block" gap="base">
        <s-stack direction="inline" gap="small" alignItems="center">
          <s-badge tone="info">Coming soon</s-badge>
          <s-text color="subdued">Your feed already works through the feed URL.</s-text>
        </s-stack>
        <div className="fs-list">
          {BENEFITS.map((b) => (
            <div key={b.title} className="fs-row fs-row--static">
              <IconTile icon={b.icon} tone={b.tone} />
              <span className="fs-row__body">
                <s-text type="strong">{b.title}</s-text>
                <s-text color="subdued">{b.body}</s-text>
              </span>
            </div>
          ))}
        </div>
      </s-stack>
      <s-button slot="secondary-actions" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--hide">
        Close
      </s-button>
    </s-modal>
  );
}
