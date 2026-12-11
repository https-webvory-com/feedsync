import { useEffect, useRef, useState } from "react";
import { MAX_IMAGE_POSITION, feedLabelFor, type FeedSettings } from "../../lib/feed/settings";
import { Dropdown } from "../../components/Dropdown";
import { TARGET_COUNTRY_CODES, countryName, languageName } from "./locales";
import { FEED_LABELS_MODAL_ID, FeedLabelsModal } from "./FeedLabelsModal";
import { LANGUAGE_MODAL_ID, LanguageModal } from "./LanguageModal";
import { SettingsCard } from "./SettingsCard";
import { CountryFlag, flagUrl } from "./CountryFlag";
import { ChoiceCards, SwitchRow } from "./controls";

const SPEC_URL = "https://support.google.com/merchants/answer/7052112";
/** Rows of countries shown before "View more". */
const COUNTRY_ROWS = 2;

/** Number of columns the grid currently lays out (follows its width). */
function useGridColumns(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const n = getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length;
      if (n > 0) setColumns(n);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, columns] as const;
}

export interface FeedSettingsFormProps {
  value: FeedSettings;
  onChange: (patch: Partial<FeedSettings>) => void;
}

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

/** Settings > Feed configuration: what goes into the Google feed. */
export function FeedSettingsForm({ value, onChange }: FeedSettingsFormProps) {
  const available = TARGET_COUNTRY_CODES.filter((c) => !value.targetCountries.includes(c));
  const onlyOne = value.targetCountries.length === 1;
  const [showAll, setShowAll] = useState(false);
  const [gridRef, columns] = useGridColumns(4);
  const limit = columns * COUNTRY_ROWS;
  const shownCountries = showAll ? value.targetCountries : value.targetCountries.slice(0, limit);
  const hiddenCount = value.targetCountries.length - shownCountries.length;

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="countries"
        icon="globe"
        tone="info"
        heading="Target countries"
        description="Where your products show on Google. Each country gets a feed label for Merchant Center."
        learnMore={SPEC_URL}
      >
        <div ref={gridRef} className="fs-country-grid">
          {shownCountries.map((code) => (
            <div key={code} className="fs-country">
              <CountryFlag code={code} />
              <span className="fs-country__text">
                <span className="fs-country__name">{countryName(code)}</span>
                <span className="fs-country__label">Label {feedLabelFor(value, code)}</span>
              </span>
              <s-button
                variant="tertiary"
                icon="x"
                disabled={onlyOne}
                accessibilityLabel={onlyOne ? "Keep at least one country" : `Remove ${countryName(code)}`}
                onClick={() => onChange({ targetCountries: value.targetCountries.filter((c) => c !== code) })}
              />
            </div>
          ))}
        </div>
        {hiddenCount > 0 || (showAll && value.targetCountries.length > limit) ? (
          <s-stack direction="inline" justifyContent="center">
            <s-button variant="tertiary" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Show less" : `View ${hiddenCount} more`}
            </s-button>
          </s-stack>
        ) : null}
        <div className="fs-card-actions">
          <div className="fs-card-actions__add">
            <Dropdown
              label="Add country"
              labelHidden
              icon="plus-circle"
              placeholder="Add country"
              searchable
              disabled={available.length === 0}
              value=""
              options={available.map((code) => ({ value: code, label: countryName(code), image: flagUrl(code) }))}
              onChange={(code) => onChange({ targetCountries: [...value.targetCountries, code] })}
            />
          </div>
          <s-button icon="label-printer" commandFor={FEED_LABELS_MODAL_ID} command="--show">
            Feed labels
          </s-button>
        </div>
        <FeedLabelsModal settings={value} onDone={(labels) => onChange({ feedLabels: labels })} />
      </SettingsCard>

      <SettingsCard
        id="language"
        icon="language"
        tone="magic"
        heading="Language"
        description="Must match the language of your Shopify product text."
        learnMore={SPEC_URL}
      >
        <div className="fs-value-row">
          <span className="fs-value-row__value">
            <s-icon type="language" size="small" />
            {languageName(value.language)}
          </span>
          <s-button commandFor={LANGUAGE_MODAL_ID} command="--show">
            Change
          </s-button>
        </div>
        <LanguageModal language={value.language} onDone={(language) => onChange({ language })} />
      </SettingsCard>

      <SettingsCard
        id="tracking"
        icon="link"
        tone="success"
        heading="UTM parameters"
        description="Added to product links so you can track Google visits. Leave empty to skip."
      >
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap="base">
          <s-text-field
            label="Campaign source"
            placeholder="e.g. google"
            value={value.utm.source}
            onInput={(e) => onChange({ utm: { ...value.utm, source: e.currentTarget.value.slice(0, 100) } })}
          />
          <s-text-field
            label="Campaign medium"
            placeholder="e.g. cpc"
            value={value.utm.medium}
            onInput={(e) => onChange({ utm: { ...value.utm, medium: e.currentTarget.value.slice(0, 100) } })}
          />
          <s-text-field
            label="Campaign name"
            placeholder="e.g. google_shopping"
            value={value.utm.campaign}
            onInput={(e) => onChange({ utm: { ...value.utm, campaign: e.currentTarget.value.slice(0, 100) } })}
          />
        </s-grid>
      </SettingsCard>

      <SettingsCard
        id="images"
        icon="image"
        tone="warning"
        heading="Main image"
        description="Which product image Google shows first. Variant images always come first."
        learnMore={SPEC_URL}
      >
        <div className="fs-field-narrow">
          <Dropdown
            label="Main image"
            labelHidden
            searchable={false}
            icon="image"
            value={String(value.imagePosition)}
            options={Array.from({ length: MAX_IMAGE_POSITION }, (_, i) => ({
              value: String(i + 1),
              label: i === 0 ? "1st image (recommended)" : `${ordinal(i + 1)} image`,
            }))}
            onChange={(v) => onChange({ imagePosition: Number(v) })}
          />
        </div>
      </SettingsCard>

      <SettingsCard
        id="content"
        icon="edit"
        tone="info"
        heading="Titles and descriptions"
        description="Which Shopify text Google gets."
        learnMore={SPEC_URL}
      >
        <ChoiceCards
          label="Title"
          value={value.titleSource}
          onChange={(titleSource) => onChange({ titleSource })}
          options={[
            { value: "product", label: "Product title", description: "As shown in your store", icon: "product", tone: "info", recommended: true },
            { value: "seo", label: "SEO title", description: "When you've set one", icon: "search", tone: "magic" },
          ]}
        />
        <SwitchRow
          label="Add variant to title"
          icon="variant"
          tone="success"
          description='e.g. "Silk Dress - Red / M"'
          checked={value.variantInTitle}
          onChange={(variantInTitle) => onChange({ variantInTitle })}
        />
        <s-divider />
        <ChoiceCards
          label="Description"
          value={value.descriptionSource}
          onChange={(descriptionSource) => onChange({ descriptionSource })}
          options={[
            { value: "product", label: "Product description", description: "Full text, without HTML", icon: "text", tone: "info", recommended: true },
            { value: "seo", label: "SEO description", description: "When you've set one", icon: "search", tone: "magic" },
          ]}
        />
        <s-divider />
        <ChoiceCards
          label="New products"
          value={value.newProducts}
          onChange={(newProducts) => onChange({ newProducts })}
          options={[
            { value: "in", label: "Add automatically", description: "Sent on the next sync", icon: "check-circle", tone: "success", recommended: true },
            { value: "out", label: "Hold back", description: "Excluded until you include them", icon: "hide", tone: "warning" },
          ]}
        />
      </SettingsCard>

      <SettingsCard
        id="checkout"
        icon="cart"
        tone="success"
        heading="Checkout link"
        badge="New"
        description="Send shoppers from Google straight to checkout with the product in the cart."
        learnMore={SPEC_URL}
      >
        <SwitchRow
          label="Send checkout links to Google"
          icon="cart"
          tone="success"
          description="In-stock products only. Keep off if Merchant Center already has a checkout URL."
          checked={value.checkoutLink}
          onChange={(checkoutLink) => onChange({ checkoutLink })}
        />
      </SettingsCard>
    </div>
  );
}
