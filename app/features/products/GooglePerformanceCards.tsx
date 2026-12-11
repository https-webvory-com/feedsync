import { StatCard, StatGrid } from "../../components/ui";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";

/**
 * Google performance KPIs. These come from Google, so until Google is connected the cards show
 * "—" and a connect prompt instead of made-up numbers.
 */
export function GooglePerformanceCards() {
  return (
    <s-section heading="Google performance">
      <s-stack direction="block" gap="base">
        <s-grid gridTemplateColumns="1fr auto" gap="small" alignItems="center">
          <s-text color="subdued">Last 30 days · Connect Google Merchant Center to see these numbers.</s-text>
          <s-button icon="link" commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
            Connect Google
          </s-button>
        </s-grid>
        <StatGrid>
          <StatCard label="Impressions" value="—" hint="Times shown on Google" icon="view" tone="info" />
          <StatCard label="Clicks" value="—" hint="Visits from Google" icon="cursor" tone="magic" />
          <StatCard label="Click-through rate" value="—" hint="Clicks ÷ impressions" icon="chart-line" tone="success" />
          <StatCard label="Conversion rate" value="—" hint="Orders ÷ clicks" icon="cart" tone="warning" />
        </StatGrid>
      </s-stack>
    </s-section>
  );
}
