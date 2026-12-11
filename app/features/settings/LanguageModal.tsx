import { useState } from "react";
import { Dropdown } from "../../components/Dropdown";
import { LANGUAGE_CODES, languageName } from "./locales";

export const LANGUAGE_MODAL_ID = "feed-language-modal";

/**
 * Change the feed's content language. Unlike tools that rebuild everything, nothing is deleted
 * here: products, exclusions and settings stay. The merchant only needs to match the language in
 * Merchant Center. The choice goes to the settings draft (saved with the save bar).
 */
export function LanguageModal({ language, onDone }: { language: string; onDone: (language: string) => void }) {
  const [next, setNext] = useState(language);
  const changed = next !== language;

  return (
    <s-modal id={LANGUAGE_MODAL_ID} heading="Change feed language" onHide={() => setNext(language)}>
      <s-stack direction="block" gap="base">
        <s-text color="subdued">
          Pick the language your Shopify titles and descriptions are written in. Google disapproves products
          whose text doesn&apos;t match.
        </s-text>
        <Dropdown
          label="Feed language"
          value={next}
          options={LANGUAGE_CODES.map((code) => ({ value: code, label: languageName(code) }))}
          onChange={setNext}
        />
        {changed && (
          <div className="fs-change-list">
            <span className="fs-change-list__item fs-tone-success">
              <s-icon type="check-circle" size="small" tone="success" />
              Your products, exclusions and settings stay as they are.
            </span>
            <span className="fs-change-list__item fs-tone-warning">
              <s-icon type="alert-triangle" size="small" tone="warning" />
              In Merchant Center, set the feed&apos;s language to {languageName(next)} too, or Google will reject it.
            </span>
          </div>
        )}
      </s-stack>

      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!changed}
        commandFor={LANGUAGE_MODAL_ID}
        command="--hide"
        onClick={() => onDone(next)}
      >
        Change to {languageName(next)}
      </s-button>
      <s-button slot="secondary-actions" commandFor={LANGUAGE_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}
