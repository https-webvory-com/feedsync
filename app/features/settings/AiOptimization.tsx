import {
  MAX_EXCLUDE_WORDS,
  MAX_SUMMARY_WORDS,
  countWords,
  type AiField,
  type AiSettings,
  type FeedSettings,
} from "../../lib/feed/settings";
import { CheckCards, ChoiceCards, SwitchRow, WordChips, type CheckOption } from "./controls";
import { CountryFlag } from "./CountryFlag";
import { SettingsCard } from "./SettingsCard";
import { countryName, languageName } from "./locales";

const AI_HELP_URL = "https://support.google.com/merchants/answer/6324415";

const FIELDS: CheckOption<AiField>[] = [
  { value: "title", label: "Titles", description: "Clear, keyword-rich, under 150 characters", icon: "text-title", tone: "info" },
  { value: "description", label: "Descriptions", description: "Benefits and details shoppers look for", icon: "text-block", tone: "magic" },
  { value: "highlights", label: "Highlights", description: "Short bullet points (product_highlight)", icon: "list-bulleted", tone: "success" },
  { value: "details", label: "Product details", description: "Specs like fabric or fit (product_detail)", icon: "info", tone: "warning" },
  { value: "age_gender", label: "Age group & gender", description: "Filled in when missing", icon: "person", tone: "info" },
  { value: "brand", label: "Brand", description: "Filled in when missing", icon: "label-printer", tone: "magic" },
];

export interface AiOptimizationProps {
  value: FeedSettings;
  onChange: (patch: Partial<FeedSettings>) => void;
  loadingDescription: boolean;
  onUseStoreDescription: () => void;
}

/** Settings > Product customization > AI optimization. Saved with the save bar like other settings. */
export function AiOptimization({ value, onChange, loadingDescription, onUseStoreDescription }: AiOptimizationProps) {
  const ai = value.ai;
  const set = (patch: Partial<AiSettings>) => onChange({ ai: { ...ai, ...patch } });
  const words = countWords(ai.shopSummary);
  const allCountries = ai.countries.length === 0;
  const toggleCountry = (code: string) => {
    const current = allCountries ? value.targetCountries : ai.countries;
    const next = current.includes(code) ? current.filter((c) => c !== code) : [...current, code];
    // Every country picked (or none left) means "all".
    set({ countries: next.length === 0 || next.length === value.targetCountries.length ? [] : next });
  };

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="ai"
        icon="wand"
        tone="magic"
        heading="AI optimization"
        badge="Early access"
        description="AI rewrites titles and descriptions for Google. Your Shopify products are never changed."
        learnMore={AI_HELP_URL}
      >
        <SwitchRow
          label={ai.enabled ? "AI optimization is on" : "AI optimization is off"}
          description="Choose what AI improves below. Writing starts when early access opens for your store."
          icon="wand"
          tone="magic"
          checked={ai.enabled}
          onChange={(enabled) => set({ enabled })}
        />
      </SettingsCard>

      <SettingsCard id="ai-fields" icon="edit" tone="info" heading="What AI improves" description="Pick at least one.">
        <CheckCards
          label="Fields"
          value={ai.fields}
          options={FIELDS}
          onChange={(fields) => fields.length > 0 && set({ fields })}
        />
      </SettingsCard>

      <SettingsCard id="ai-products" icon="product" tone="success" heading="Which products" description="Start where it helps most.">
        <ChoiceCards
          label="Products"
          value={ai.scope}
          onChange={(scope) => set({ scope })}
          options={[
            {
              value: "needs_work",
              label: "Products that need work",
              description: "Blocked or needs attention in Products",
              icon: "alert-triangle",
              tone: "warning",
              recommended: true,
            },
            {
              value: "score_below",
              label: `Feed score below ${ai.scoreBelow}`,
              description: "Set your own score limit",
              icon: "star",
              tone: "info",
            },
            { value: "all", label: "All products", description: "Every product in the feed", icon: "product", tone: "success" },
          ]}
        />
        {ai.scope === "score_below" && (
          <s-number-field
            label="Score limit"
            details="Products with a lower feed score are optimized"
            min={1}
            max={100}
            value={String(ai.scoreBelow)}
            onChange={(e) => {
              const n = Math.round(Number(e.currentTarget.value));
              if (n >= 1 && n <= 100) set({ scoreBelow: n });
            }}
          />
        )}
        <div className="fs-choice-group">
          <span className="fs-choice-group__label">Countries · {languageName(value.language)}</span>
          <div className="fs-toggle-chips">
            {value.targetCountries.map((code) => {
              const on = allCountries || ai.countries.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  className="fs-toggle-chip"
                  aria-pressed={on}
                  onClick={() => toggleCountry(code)}
                >
                  <CountryFlag code={code} />
                  {countryName(code)}
                </button>
              );
            })}
          </div>
        </div>
      </SettingsCard>

      <SettingsCard id="ai-review" icon="check-circle" tone="success" heading="How changes go live" description="You stay in control of what Google sees.">
        <ChoiceCards
          label="Approval"
          value={ai.mode}
          onChange={(mode) => set({ mode })}
          options={[
            {
              value: "review",
              label: "I review first",
              description: "Approve or edit each suggestion in Products",
              icon: "view",
              tone: "success",
              recommended: true,
            },
            {
              value: "auto",
              label: "Automatic",
              description: "Suggestions go straight into the feed",
              icon: "bolt",
              tone: "warning",
            },
          ]}
        />
        <SwitchRow
          label="Keep optimized products up to date"
          description="Optimize again when a product changes in Shopify"
          icon="refresh"
          tone="info"
          checked={ai.reoptimize}
          onChange={(reoptimize) => set({ reoptimize })}
        />
      </SettingsCard>

      <SettingsCard
        id="ai-words"
        icon="disabled"
        tone="critical"
        heading="Words AI never uses"
        description="Promotional words like these get products disapproved by Google."
      >
        <WordChips
          label="Excluded words"
          words={ai.excludeWords}
          max={MAX_EXCLUDE_WORDS}
          placeholder="Add a word, or several separated by commas"
          onChange={(excludeWords) => set({ excludeWords })}
        />
      </SettingsCard>

      <SettingsCard
        id="ai-summary"
        icon="store"
        tone="info"
        heading="About your store"
        description="A short summary gives AI your brand voice and what you sell."
        action={
          <s-button icon="store-import" loading={loadingDescription} onClick={onUseStoreDescription}>
            Use store description
          </s-button>
        }
      >
        <s-text-area
          label="Store summary"
          labelAccessibilityVisibility="exclusive"
          rows={6}
          placeholder="For example: Affordable prom and wedding dresses from Los Angeles, shipped fast across the US."
          value={ai.shopSummary}
          error={words > MAX_SUMMARY_WORDS ? `Keep it under ${MAX_SUMMARY_WORDS} words` : undefined}
          onInput={(e) => set({ shopSummary: e.currentTarget.value })}
        />
        <s-text color="subdued">
          {words}/{MAX_SUMMARY_WORDS} words
        </s-text>
      </SettingsCard>
    </div>
  );
}
