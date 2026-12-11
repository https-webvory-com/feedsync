import { useState } from "react";
import { IconTile } from "../../components/ui";

const MODAL_ID = "feedback-modal";

export interface FeedbackCardProps {
  onSubmit: (rating: "good" | "bad" | "dismissed", message?: string) => void;
}

/**
 * Asks how the app is going. "Bad" opens a note so we can fix it. Shown at most every 90 days
 * (see lib/feedback.server.ts). Never asks for a store review on a click: Shopify doesn't allow that.
 */
export function FeedbackCard({ onSubmit }: FeedbackCardProps) {
  const [message, setMessage] = useState("");

  return (
    <s-section accessibilityLabel="Feedback">
      <div className="fs-feedback">
        <IconTile icon="chat" tone="magic" />
        <span className="fs-row__body">
          <s-text type="strong">How is FeedSync working for you?</s-text>
          <s-text color="subdued">Your answer goes straight to the team building it.</s-text>
        </span>
        <s-stack direction="inline" gap="small" alignItems="center">
          <s-button icon="thumbs-up" onClick={() => onSubmit("good")}>
            Good
          </s-button>
          <s-button icon="thumbs-down" commandFor={MODAL_ID} command="--show">
            Bad
          </s-button>
          <s-button
            variant="tertiary"
            icon="x"
            accessibilityLabel="Dismiss feedback"
            onClick={() => onSubmit("dismissed")}
          />
        </s-stack>
      </div>

      <s-modal id={MODAL_ID} heading="What should we improve?">
        <s-text-area
          label="Tell us what went wrong"
          rows={4}
          maxLength={2000}
          value={message}
          onInput={(e) => setMessage(e.currentTarget.value)}
        />
        <s-button
          slot="primary-action"
          variant="primary"
          commandFor={MODAL_ID}
          command="--hide"
          onClick={() => {
            onSubmit("bad", message);
            setMessage("");
          }}
        >
          Send feedback
        </s-button>
        <s-button slot="secondary-actions" commandFor={MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-section>
  );
}
