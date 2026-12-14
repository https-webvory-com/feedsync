import { useState } from "react";
import { IconTile, type Tone } from "../../components/ui";

const MODAL_ID = "feature-idea-modal";

/** Newest first. Keep 3 entries, one short line each. */
const NEWS: { date: string; icon: string; tone: Tone; text: string }[] = [
  { date: "Dec 2026", icon: "chart-line", tone: "info", text: "Analytics: product details, prices, stock and brands at a glance" },
  { date: "Dec 2026", icon: "product", tone: "success", text: "Full catalog sync, no product limit, with a Stop button" },
  { date: "Dec 2026", icon: "list-bulleted", tone: "magic", text: "Google category filled in from your Shopify category" },
];

export interface NewsCardProps {
  onSuggest: (idea: string) => void;
  sending: boolean;
}

/** What changed lately, and a way to ask for the next feature. */
export function NewsCard({ onSuggest, sending }: NewsCardProps) {
  const [idea, setIdea] = useState("");

  return (
    <div className="fs-an-card fs-an-card--flat">
      <div className="fs-an-card__head">
        <span className="fs-an-card__title">
          <IconTile icon="megaphone" tone="magic" />
          <span>
            <s-text type="strong">What&apos;s new</s-text>
            <span className="fs-an-card__sub">Latest improvements to FeedSync</span>
          </span>
        </span>
      </div>
      <div className="fs-list">
        {NEWS.map((n) => (
          <div key={n.text} className="fs-row fs-row--static">
            <IconTile icon={n.icon} tone={n.tone} />
            <span className="fs-row__body">
              <s-text>{n.text}</s-text>
            </span>
            <span className="fs-row__meta">{n.date}</span>
          </div>
        ))}
      </div>
      <div className="fs-an-suggest">
        <IconTile icon="lightbulb" tone="warning" />
        <s-text color="subdued">Missing something? Tell us what to build next.</s-text>
        <s-button icon="plus" loading={sending} commandFor={MODAL_ID} command="--show">
          Suggest a feature
        </s-button>
      </div>

      <s-modal id={MODAL_ID} heading="Suggest a feature">
        <s-text-area
          label="What would help you most?"
          rows={4}
          maxLength={2000}
          placeholder="For example: a weekly email with my feed health"
          value={idea}
          onInput={(e) => setIdea(e.currentTarget.value)}
        />
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={!idea.trim()}
          commandFor={MODAL_ID}
          command="--hide"
          onClick={() => {
            if (!idea.trim()) return;
            onSuggest(idea);
            setIdea("");
          }}
        >
          Send idea
        </s-button>
        <s-button slot="secondary-actions" commandFor={MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </div>
  );
}
