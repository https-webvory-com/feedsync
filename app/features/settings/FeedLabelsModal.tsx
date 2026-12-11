import { useState } from "react";
import { FEED_LABEL_PATTERN, cleanFeedLabel, feedLabelFor, type FeedSettings } from "../../lib/feed/settings";
import { CountryFlag } from "./CountryFlag";
import { countryName, languageName } from "./locales";

export const FEED_LABELS_MODAL_ID = "feed-labels-modal";
const LABEL_HELP = "https://support.google.com/merchants/answer/12453549";

export interface FeedLabelsModalProps {
  settings: Pick<FeedSettings, "targetCountries" | "feedLabels" | "language">;
  /** Called with the full label map when the merchant clicks Done. */
  onDone: (feedLabels: Record<string, string>) => void;
}

/**
 * One Merchant Center feed label per country + language. Edits stay local until Done, then go to
 * the settings draft (saved with the page's save bar).
 */
export function FeedLabelsModal({ settings, onDone }: FeedLabelsModalProps) {
  const current = () =>
    Object.fromEntries(settings.targetCountries.map((c) => [c, feedLabelFor(settings, c)]));
  const [labels, setLabels] = useState<Record<string, string>>(current);
  // Re-read the saved labels whenever the modal opens or the countries change.
  const key = JSON.stringify([settings.targetCountries, settings.feedLabels]);
  const [baseKey, setBaseKey] = useState(key);
  if (baseKey !== key) {
    setBaseKey(key);
    setLabels(current());
  }

  const invalid = settings.targetCountries.filter((c) => !FEED_LABEL_PATTERN.test(labels[c] ?? ""));
  const changed = settings.targetCountries.some((c) => (labels[c] ?? "") !== feedLabelFor(settings, c));
  const language = languageName(settings.language);

  return (
    <s-modal id={FEED_LABELS_MODAL_ID} heading="Feed labels" size="base" onHide={() => setLabels(current())}>
      <s-stack direction="block" gap="base">
        <s-text color="subdued">
          Merchant Center groups products by feed label. Use the same label when you add the feed there.{" "}
          <s-link href={LABEL_HELP} target="_blank">
            Learn more
          </s-link>
        </s-text>

        <div className="fs-labels">
          <span className="fs-labels__head">Country · language</span>
          <span className="fs-labels__head">Feed label</span>
          {settings.targetCountries.map((code) => {
            const bad = invalid.includes(code);
            return (
              <div key={code} className="fs-labels__row">
                <span className="fs-labels__country">
                  <CountryFlag code={code} size={24} />
                  <span>
                    {countryName(code)} <span className="fs-labels__lang">· {language}</span>
                  </span>
                </span>
                <s-text-field
                  label={`Feed label for ${countryName(code)}`}
                  labelAccessibilityVisibility="exclusive"
                  value={labels[code] ?? ""}
                  placeholder={code}
                  error={bad ? "Use 1–20 letters, numbers, - or _" : undefined}
                  onInput={(e) => {
                    const value = cleanFeedLabel(e.currentTarget.value);
                    setLabels((cur) => ({ ...cur, [code]: value }));
                  }}
                />
              </div>
            );
          })}
        </div>

        <s-banner tone="info">
          Changing a label later makes Merchant Center treat it as a new feed for that country.
        </s-banner>
      </s-stack>

      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!changed || invalid.length > 0}
        commandFor={FEED_LABELS_MODAL_ID}
        command="--hide"
        onClick={() => onDone(labels)}
      >
        Done
      </s-button>
      <s-button slot="secondary-actions" commandFor={FEED_LABELS_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}
