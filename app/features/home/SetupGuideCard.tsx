import { useAppBridge } from "@shopify/app-bridge-react";
import { Meter } from "../../components/ui";

export interface SetupGuideCardProps {
  feedUrl: string;
  synced: boolean;
  noBlocked: boolean;
}

/** Three steps to get listed on Google, with progress. Step 3 is manual (in Merchant Center). */
export function SetupGuideCard({ feedUrl, synced, noBlocked }: SetupGuideCardProps) {
  const shopify = useAppBridge();
  const doneCount = [synced, noBlocked].filter(Boolean).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      shopify.toast.show("Feed URL copied");
    } catch {
      shopify.toast.show("Couldn't copy. Select the URL and copy it manually.", { isError: true });
    }
  };

  return (
    <s-section slot="aside" heading="Get listed on Google">
      <s-stack direction="block" gap="small">
        <s-text color="subdued">{doneCount} of 3 steps done</s-text>
        <Meter percent={(doneCount / 3) * 100} tone="success" />

        <div>
          <div className={`fs-step${synced ? " fs-step--done" : ""}`}>
            <span className="fs-step__marker">{synced ? "✓" : "1"}</span>
            <div className="fs-step__body">
              <s-text type="strong">Sync your products</s-text>
              <s-text color="subdued">We turn every active variant into a Google listing.</s-text>
            </div>
          </div>

          <div className={`fs-step${noBlocked ? " fs-step--done" : ""}`}>
            <span className="fs-step__marker">{noBlocked ? "✓" : "2"}</span>
            <div className="fs-step__body">
              <s-text type="strong">Fix blocked variants</s-text>
              <s-text color="subdued">Items with errors are rejected by Google.</s-text>
              {!noBlocked && (
                <s-stack direction="inline">
                  <s-button href="/app/products?view=blocked">Review blocked</s-button>
                </s-stack>
              )}
            </div>
          </div>

          <div className="fs-step">
            <span className="fs-step__marker">3</span>
            <div className="fs-step__body">
              <s-text type="strong">Add your feed to Merchant Center</s-text>
              <s-text color="subdued">
                In Google Merchant Center, add a product source with a scheduled fetch and paste this URL.
              </s-text>
              <code className="fs-code">{feedUrl}</code>
              <s-stack direction="inline" gap="small">
                <s-button icon="clipboard" onClick={copy}>
                  Copy URL
                </s-button>
                <s-button icon="external" variant="tertiary" href="https://merchants.google.com" target="_blank">
                  Open Merchant Center
                </s-button>
              </s-stack>
            </div>
          </div>
        </div>
      </s-stack>
    </s-section>
  );
}
