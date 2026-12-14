import { useState } from "react";
import {
  LOCAL_CURRENCY,
  MAX_BLOCKLIST_RULES,
  type BlocklistRule,
  type PowerSettings,
} from "../../lib/feed/powertools";
import type { FeedSettings } from "../../lib/feed/settings";
import { Dropdown } from "../../components/Dropdown";
import { IconTile } from "../../components/ui";
import { CountryFlag } from "./CountryFlag";
import { SettingsCard } from "./SettingsCard";
import { SwitchRow } from "./controls";
import { LANGUAGE_CODES, countryName, languageName } from "./locales";
import { arrowNav } from "../../components/a11y";

const BLOCKLIST_MODAL_ID = "blocklist-rule-modal";
const EXCLUDED_COUNTRY_HELP = "https://support.google.com/merchants/answer/9837523";
const IMPORT_HELP = "https://support.google.com/merchants/answer/7052112";
const CURRENCY_HELP = "https://support.google.com/merchants/answer/160637";
const LANGUAGE_HELP = "https://support.google.com/merchants/answer/160637";
const LOCAL_HELP = "https://support.google.com/merchants/answer/3061198";

// ---------------------------------------------------------------------------
// Blocklist
// ---------------------------------------------------------------------------

export interface BlocklistSources {
  collections: { handle: string; title: string }[];
  productTypes: string[];
}

type RuleDraft = Omit<BlocklistRule, "id"> & { id?: string };
const blankRule = (): RuleDraft => ({ countries: [], collections: [], productTypes: [] });

export interface BlocklistProps {
  rules: BlocklistRule[];
  targets: string[];
  sources: BlocklistSources | null;
  loadingSources: boolean;
  /** "save" or "delete:<id>" while sending. */
  pending: string | null;
  onLoadSources: () => void;
  onSave: (rule: RuleDraft) => void;
  onDelete: (id: string) => void;
}

/** Power tools > Blocklist: hide products from Shopping ads in chosen countries. */
export function BlocklistSettings(p: BlocklistProps) {
  const [draft, setDraft] = useState<RuleDraft>(blankRule);
  const collectionTitle = (handle: string) => p.sources?.collections.find((c) => c.handle === handle)?.title ?? handle;
  const open = (rule?: BlocklistRule) => {
    setDraft(rule ? structuredClone(rule) : blankRule());
    if (!p.sources && !p.loadingSources) p.onLoadSources();
  };

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="blocklist"
        icon="disabled"
        tone="critical"
        heading="Blocklist"
        description="Stop showing some products in some countries, like swimwear in winter markets. They stay in the feed."
        learnMore={EXCLUDED_COUNTRY_HELP}
        action={
          <s-button
            variant="primary"
            icon="plus"
            disabled={p.rules.length >= MAX_BLOCKLIST_RULES}
            commandFor={BLOCKLIST_MODAL_ID}
            command="--show"
            onClick={() => open()}
          >
            Add rule
          </s-button>
        }
      />

      {p.rules.length === 0 ? (
        <SettingsCard
          id="blocklist-empty"
          icon="globe"
          tone="info"
          heading="No blocklist rules"
          description="Every product can show in every target country."
        />
      ) : (
        <div className="fs-rule-list">
          {p.rules.map((rule) => (
            <div key={rule.id} className="fs-rule fs-rule--block">
              <span className="fs-flag-stack" aria-hidden="true">
                {rule.countries.slice(0, 3).map((c) => (
                  <CountryFlag key={c} code={c} />
                ))}
              </span>
              <span className="fs-rule__text">
                <span className="fs-rule__name">
                  Hidden in {rule.countries.map(countryName).slice(0, 3).join(", ")}
                  {rule.countries.length > 3 ? ` +${rule.countries.length - 3} more` : ""}
                </span>
                <span className="fs-rule__desc">
                  {rule.collections.length + rule.productTypes.length === 0
                    ? "All products"
                    : [
                        rule.collections.length ? `Collections: ${rule.collections.map(collectionTitle).join(", ")}` : "",
                        rule.productTypes.length ? `Types: ${rule.productTypes.join(", ")}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · or ")}
                </span>
              </span>
              <s-button
                variant="tertiary"
                icon="edit"
                accessibilityLabel="Edit rule"
                commandFor={BLOCKLIST_MODAL_ID}
                command="--show"
                onClick={() => open(rule)}
              />
              <s-button
                variant="tertiary"
                tone="critical"
                icon="delete"
                accessibilityLabel="Delete rule"
                loading={p.pending === `delete:${rule.id}`}
                onClick={() => p.onDelete(rule.id)}
              />
            </div>
          ))}
        </div>
      )}

      <s-modal id={BLOCKLIST_MODAL_ID} heading={draft.id ? "Edit blocklist rule" : "Add blocklist rule"}>
        <s-stack direction="block" gap="base">
          <div className="fs-choice-group">
            <span className="fs-choice-group__label">Hide in these countries</span>
            <div className="fs-toggle-chips">
              {p.targets.map((code) => (
                <button
                  key={code}
                  type="button"
                  className="fs-toggle-chip"
                  aria-pressed={draft.countries.includes(code)}
                  onClick={() =>
                    setDraft({
                      ...draft,
                      countries: draft.countries.includes(code) ? draft.countries.filter((c) => c !== code) : [...draft.countries, code],
                    })
                  }
                >
                  <CountryFlag code={code} />
                  {countryName(code)}
                </button>
              ))}
            </div>
          </div>

          {p.loadingSources && !p.sources ? (
            <s-stack direction="inline" gap="small" alignItems="center">
              <s-spinner accessibilityLabel="Loading collections" size="base" />
              <s-text color="subdued">Loading collections and product types…</s-text>
            </s-stack>
          ) : (
            <>
              <PickList
                label="Products in these collections"
                values={draft.collections}
                labelOf={collectionTitle}
                options={(p.sources?.collections ?? []).map((c) => ({ value: c.handle, label: c.title }))}
                onChange={(collections) => setDraft({ ...draft, collections })}
              />
              <PickList
                label="Or with these product types"
                values={draft.productTypes}
                labelOf={(v) => v}
                options={(p.sources?.productTypes ?? []).map((t) => ({ value: t, label: t }))}
                onChange={(productTypes) => setDraft({ ...draft, productTypes })}
              />
              <s-text color="subdued">Leave both empty to hide every product in the chosen countries.</s-text>
            </>
          )}
        </s-stack>
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={draft.countries.length === 0}
          loading={p.pending === "save"}
          commandFor={BLOCKLIST_MODAL_ID}
          command="--hide"
          onClick={() => p.onSave(draft)}
        >
          Save rule
        </s-button>
        <s-button slot="secondary-actions" commandFor={BLOCKLIST_MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </div>
  );
}

/** Multi-select as removable chips plus an "Add" dropdown. */
function PickList({
  label,
  values,
  options,
  labelOf,
  onChange,
}: {
  label: string;
  values: string[];
  options: { value: string; label: string }[];
  labelOf: (v: string) => string;
  onChange: (values: string[]) => void;
}) {
  const left = options.filter((o) => !values.includes(o.value));
  return (
    <div className="fs-choice-group">
      <span className="fs-choice-group__label">{label}</span>
      {values.length > 0 && (
        <div className="fs-words__list">
          {values.map((v) => (
            <span key={v} className="fs-word fs-word--neutral">
              {labelOf(v)}
              <button type="button" className="fs-word__x" aria-label={`Remove ${labelOf(v)}`} onClick={() => onChange(values.filter((x) => x !== v))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {left.length > 0 ? (
        <div className="fs-field-narrow">
          <Dropdown
            label={`Add to ${label.toLowerCase()}`}
            labelHidden
            icon="plus-circle"
            value=""
            placeholder="Add"
            options={left}
            onChange={(v) => onChange([...values, v])}
          />
        </div>
      ) : options.length === 0 ? (
        <s-text color="subdued">None in your store.</s-text>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Import / export
// ---------------------------------------------------------------------------

export interface ActivityRow {
  id: string;
  type: string;
  name: string;
  status: string;
  rows: number;
  message: string | null;
  createdAt: string;
}

export interface ImportExportProps {
  importedItems: number;
  activity: ActivityRow[];
  importing: boolean;
  exporting: boolean;
  clearing: boolean;
  onImport: (file: File) => void;
  onExport: () => void;
  onClear: () => void;
}

/** Power tools > Import / export: edit feed values in a spreadsheet and bring them back. */
export function ImportExport(p: ImportExportProps) {
  const [filter, setFilter] = useState<"all" | "import" | "export">("all");
  const rows = p.activity.filter((a) => filter === "all" || a.type === filter);
  const date = (iso: string) =>
    new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="fs-settings-form">
      <div className="fs-two-col">
        <SettingsCard
          id="export"
          icon="export"
          tone="info"
          heading="1. Export"
          description="Download your feed as a CSV: exactly what Google gets."
          action={
            <s-button icon="export" loading={p.exporting} onClick={p.onExport}>
              Export CSV
            </s-button>
          }
        />
        <SettingsCard
          id="import"
          icon="import"
          tone="success"
          heading="2. Edit and import"
          description="Change values in Excel or Sheets, save as CSV, then upload. Keep the id column."
          learnMore={IMPORT_HELP}
        >
          <s-drop-zone
            label="Upload CSV or TSV"
            labelAccessibilityVisibility="exclusive"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
            disabled={p.importing}
            onInput={(e) => {
              const file = (e.currentTarget as unknown as { files?: File[] }).files?.[0];
              if (file) p.onImport(file);
            }}
          />
          {p.importing && (
            <s-stack direction="inline" gap="small" alignItems="center">
              <s-spinner accessibilityLabel="Importing" size="base" />
              <s-text color="subdued">Importing…</s-text>
            </s-stack>
          )}
        </SettingsCard>
      </div>

      {p.importedItems > 0 && (
        <div className="fs-value-row fs-value-row--wide">
          <span className="fs-value-row__text">
            <s-text>
              <b>{p.importedItems.toLocaleString("en-US")}</b> products use imported values
            </s-text>
            <s-text color="subdued">Imported values win over rules and metafields. Empty cells change nothing.</s-text>
          </span>
          <s-button tone="critical" loading={p.clearing} onClick={p.onClear}>
            Remove imported values
          </s-button>
        </div>
      )}

      <SettingsCard id="activity" icon="clock" tone="neutral" heading="Activity" description="Imports and exports from the last 7 days.">
        {p.activity.length === 0 ? (
          <s-text color="subdued">Nothing yet.</s-text>
        ) : (
          <div className="fs-activity">
            <div className="fs-segmented" role="tablist" tabIndex={-1} onKeyDown={arrowNav} aria-label="Show">
              {(["all", "import", "export"] as const).map((f) => (
                <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
                  {f === "all" ? "All" : f === "import" ? "Imports" : "Exports"}
                </button>
              ))}
            </div>
            {rows.map((a) => (
              <div key={a.id} className="fs-activity__row">
                <IconTile icon={a.type === "import" ? "import" : "export"} tone={a.type === "import" ? "success" : "info"} />
                <span className="fs-activity__text">
                  <span className="fs-activity__name">{a.name}</span>
                  <span className="fs-activity__meta">
                    {a.rows.toLocaleString("en-US")} products · {date(a.createdAt)}
                    {a.status === "failed" && a.message ? ` · ${a.message}` : ""}
                  </span>
                </span>
                <s-badge tone={a.status === "completed" ? "success" : "critical"}>{a.status === "completed" ? "Completed" : "Failed"}</s-badge>
              </div>
            ))}
          </div>
        )}
      </SettingsCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Multi-currency, multi-language, local inventory
// ---------------------------------------------------------------------------

type PrefProps = { value: FeedSettings; onChange: (patch: Partial<FeedSettings>) => void };

function usePower({ value, onChange }: PrefProps) {
  const s = value.power;
  return [s, (patch: Partial<PowerSettings>) => onChange({ power: { ...s, ...patch } })] as const;
}

const LANGUAGE_NOTE =
  "Translations come from Shopify on every sync (up to 5 languages). In Merchant Center, add each country's own feed URL and set its language.";
const LANGUAGE_CONNECT_NOTE = "Saved now. Connect translations to send them; until then every country gets the feed language.";
const LOCAL_PRICE_NOTE = "Local prices come from Shopify Markets on every sync. Up to 10 countries get local prices.";
const CONNECT_NOTE = "Saved now. Connect Shopify Markets to send local prices; until then every country gets the store currency.";

/** Power tools > Multi-currency: store or local currency per target country. */
export function CurrencySettings(
  props: PrefProps & { storeCurrency: string | null; marketsConnected: boolean; connecting: boolean; onConnect: () => void },
) {
  const [s, set] = usePower(props);
  const store = props.storeCurrency ?? "Store";
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="currency"
        icon="money"
        tone="success"
        heading="Currency per country"
        badge={props.marketsConnected ? undefined : "Needs Shopify Markets"}
        description="Shoppers trust prices in their own currency. Choose what each country sees."
        learnMore={props.marketsConnected ? CURRENCY_HELP : undefined}
        action={
          props.marketsConnected ? undefined : (
            <s-button variant="primary" icon="globe" loading={props.connecting || undefined} onClick={props.onConnect}>
              Connect Markets
            </s-button>
          )
        }
      >
        <div className="fs-country-prefs">
          {props.value.targetCountries.map((code) => {
            const local = LOCAL_CURRENCY[code];
            const sameAsStore = !local || local === props.storeCurrency;
            const current = sameAsStore ? "store" : (s.currency[code] ?? "local");
            return (
              <div key={code} className="fs-country-pref">
                <CountryFlag code={code} />
                <span className="fs-country-pref__name">{countryName(code)}</span>
                <div className="fs-segmented" role="radiogroup" tabIndex={-1} onKeyDown={arrowNav} aria-label={`Currency for ${countryName(code)}`}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={current === "store"}
                    onClick={() => set({ currency: { ...s.currency, [code]: "store" } })}
                  >
                    {store}
                  </button>
                  {!sameAsStore && (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={current === "local"}
                      onClick={() => set({ currency: { ...s.currency, [code]: "local" } })}
                    >
                      {local} · local
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <s-text color="subdued">{props.marketsConnected ? LOCAL_PRICE_NOTE : CONNECT_NOTE}</s-text>
      </SettingsCard>
    </div>
  );
}

/** What the loader sends about Shopify translations (lib/translations.server.ts). */
export interface TranslationsInfo {
  granted: boolean;
  /** Published store languages. */
  locales: { locale: string; name: string; primary: boolean }[];
  /** In the stored feed, per country: language and translated product count. */
  live: Record<string, { lang: string; products: number }>;
}

/** Power tools > Multi-language: content language per target country (from Shopify translations). */
export function LanguageSettings(
  props: PrefProps & { translations: TranslationsInfo | null; connecting: boolean; onConnect: () => void },
) {
  const [s, set] = usePower(props);
  const info = props.translations;
  const granted = info?.granted ?? false;
  const primary = info?.locales.find((l) => l.primary)?.locale ?? props.value.language;
  // Connected: the store's own published languages. Otherwise the common list (saved for later).
  const options =
    granted && info?.locales.length
      ? info.locales.map((l) => ({ value: l.locale, label: l.primary ? `${l.name} · main language` : l.name }))
      : LANGUAGE_CODES.map((c) => ({ value: c, label: languageName(c) }));
  const status = (code: string) => {
    const lang = s.languages[code] ?? props.value.language;
    if (lang.toLowerCase() === primary.toLowerCase()) return { tone: "neutral", text: "Main language" };
    if (!granted) return null;
    if (!info?.locales.some((l) => l.locale.toLowerCase() === lang.toLowerCase())) return { tone: "warning", text: "Not published in your store" };
    const live = info.live[code];
    if (live?.lang === lang) return { tone: "success", text: `${live.products.toLocaleString("en-US")} products translated` };
    return { tone: "info", text: "After next sync" };
  };
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="languages"
        icon="language"
        tone="info"
        heading="Language per country"
        badge={granted ? undefined : "Needs translations access"}
        description="Send titles and descriptions in each country's language, using your Shopify translations."
        learnMore={granted ? LANGUAGE_HELP : undefined}
        action={
          granted ? undefined : (
            <s-button variant="primary" icon="language" loading={props.connecting || undefined} onClick={props.onConnect}>
              Connect translations
            </s-button>
          )
        }
      >
        <SwitchRow
          label={s.multiLanguage ? "Multi-language feed is on" : "Multi-language feed is off"}
          description={s.multiLanguage ? "Pick a language for each country." : `Every country gets ${languageName(props.value.language)}.`}
          icon="language"
          tone="info"
          checked={s.multiLanguage}
          onChange={(multiLanguage) => set({ multiLanguage })}
        />
        {s.multiLanguage && (
          <div className="fs-country-prefs">
            {props.value.targetCountries.map((code) => {
              const st = s.multiLanguage ? status(code) : null;
              return (
                <div key={code} className="fs-country-pref">
                  <CountryFlag code={code} />
                  <span className="fs-country-pref__name">
                    {countryName(code)}
                    {st && <span className={`fs-pill fs-tone-${st.tone} fs-country-pref__status`}>{st.text}</span>}
                  </span>
                  <div className="fs-country-pref__control">
                    <Dropdown
                      label={`Language for ${countryName(code)}`}
                      labelHidden
                      value={s.languages[code] ?? props.value.language}
                      options={options}
                      onChange={(lang) => set({ languages: { ...s.languages, [code]: lang } })}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <s-text color="subdued">{granted ? LANGUAGE_NOTE : LANGUAGE_CONNECT_NOTE}</s-text>
      </SettingsCard>
    </div>
  );
}

/** Power tools > Local inventory: in-store stock for nearby shoppers. */
export function LocalInventorySettings(props: PrefProps) {
  const [s, set] = usePower(props);
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="local-inventory"
        icon="location"
        tone="magic"
        heading="Local inventory"
        badge="Coming soon"
        description="Show shoppers near your stores what is in stock there."
        learnMore={LOCAL_HELP}
      >
        <SwitchRow
          label={s.localInventory ? "Local inventory is on" : "Local inventory is off"}
          description="Stock per store is sent with every product sync."
          icon="location"
          tone="magic"
          checked={s.localInventory}
          onChange={(localInventory) => set({ localInventory })}
        />
        <div className="fs-steps">
          {[
            "A Google Business Profile for each store",
            "A store code on each profile, the same as the Shopify location",
            "Local inventory ads turned on in Merchant Center",
          ].map((step, i) => (
            <div key={step} className="fs-step">
              <span className="fs-step__num">{i + 1}</span>
              {step}
            </div>
          ))}
        </div>
      </SettingsCard>
    </div>
  );
}

