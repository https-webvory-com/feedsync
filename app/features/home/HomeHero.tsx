import { HealthRing, StatusBar, type Segment } from "../../components/ui";
import type { ProductView } from "../products";

export interface HomeHeroProps {
  counts: Record<ProductView, number>;
  readyPercent: number;
}

function headline(counts: Record<ProductView, number>, readyPercent: number) {
  const inFeed = counts.all - counts.excluded;
  if (inFeed === 0) {
    return {
      title: "Your feed is empty",
      body: "Refresh the feed to bring in your active products from Shopify.",
    };
  }
  if (counts.blocked > 0) {
    return {
      title: `${counts.blocked.toLocaleString("en-US")} variants are blocked from Google`,
      body: "Google rejects items with errors. Fix these first — each fix puts a product back in front of shoppers.",
    };
  }
  if (counts.attention > 0) {
    return {
      title: `${readyPercent}% of your feed is ready — ${counts.attention.toLocaleString("en-US")} variants can rank higher`,
      body: "These are accepted by Google but miss details like brand, size or category that help them show up.",
    };
  }
  return {
    title: "Every variant is ready for Google",
    body: "Nice work. Keep an eye here after big catalog changes.",
  };
}

/** Top of Home: health ring, a plain-language headline and the single next best action. */
export function HomeHero({ counts, readyPercent }: HomeHeroProps) {
  const segments: Segment[] = [
    { key: "ready", label: "Ready", value: counts.ready, tone: "success", to: "/app/products?view=ready" },
    { key: "attention", label: "Needs attention", value: counts.attention, tone: "warning", to: "/app/products?view=attention" },
    { key: "blocked", label: "Blocked", value: counts.blocked, tone: "critical", to: "/app/products?view=blocked" },
    { key: "excluded", label: "Excluded", value: counts.excluded, tone: "neutral", to: "/app/products?view=excluded" },
  ];
  const { title, body } = headline(counts, readyPercent);
  const cta =
    counts.blocked > 0
      ? { label: `Fix ${counts.blocked.toLocaleString("en-US")} blocked`, href: "/app/products?view=blocked" }
      : counts.attention > 0
        ? { label: "Improve listings", href: "/app/products?view=attention" }
        : { label: "View products", href: "/app/products" };

  return (
    <s-section accessibilityLabel="Feed health overview">
      <div className="fs-hero">
        <HealthRing
          segments={segments.filter((s) => s.key !== "excluded")}
          value={`${readyPercent}%`}
          caption="ready for Google"
        />
        <div className="fs-hero__body">
          <span className="fs-hero__title">{title}</span>
          <s-paragraph color="subdued">{body}</s-paragraph>
          <StatusBar segments={segments} label="Variants by status" />
          <s-stack direction="inline" gap="small">
            <s-button variant="primary" href={cta.href}>
              {cta.label}
            </s-button>
            <s-button href="/app/products">All products</s-button>
          </s-stack>
        </div>
      </div>
    </s-section>
  );
}
