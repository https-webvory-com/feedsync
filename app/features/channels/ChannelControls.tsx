import { useAppBridge } from "@shopify/app-bridge-react";
import { COLUMN_FIELDS, MAX_COLUMNS, cleanColumnName, type ChannelGroupIdFormat, type ChannelItemIdFormat, type ChannelSettings, type ChannelUtm, type CustomColumn } from "../../lib/feed/channels";
import { arrowNav } from "../../components/a11y";
import type { Tone } from "../../components/ui";
import { Dropdown } from "../../components/Dropdown";
import { CountryFlag } from "../settings/CountryFlag";
import { countryName } from "../settings/locales";

/** Channels with a self-hosted logo in /public/logos (Simple Icons, CC0; see LICENSE.txt there). */
const LOGOS = new Set(["google", "meta", "pinterest", "tiktok", "snapchat", "x"]);

/**
 * Logo tile for a channel: the platform's logo on white (Snapchat on its yellow), or a letter mark
 * where no free logo exists (Microsoft Bing) and for custom feeds.
 */
export function ChannelMark({ id, mark, size = "base" }: { id: string; mark: string; size?: "base" | "large" }) {
  const sizeClass = size === "large" ? " fs-ch-mark--lg" : "";
  if (LOGOS.has(id)) {
    return (
      <span className={`fs-ch-mark fs-ch-mark--logo fs-ch-mark--${id}${sizeClass}`} aria-hidden="true">
        <img src={`/logos/${id}.svg`} alt="" width={22} height={22} decoding="async" />
      </span>
    );
  }
  return (
    <span className={`fs-ch-mark fs-tone-${CHANNEL_TONE[id] ?? "neutral"} fs-ch-mark--${id}${sizeClass}`} aria-hidden="true">
      {mark}
    </span>
  );
}

export const CHANNEL_TONE: Record<string, Tone> = {
  google: "info",
  meta: "info",
  microsoft: "success",
  pinterest: "critical",
  tiktok: "neutral",
  snapchat: "warning",
  x: "neutral",
  custom: "magic",
};

export interface FeedUrlRow {
  country: string;
  url: string;
}

/** One row per country: flag, URL, copy and download. */
export function FeedUrlList({ rows, disabled }: { rows: FeedUrlRow[]; disabled?: boolean }) {
  const shopify = useAppBridge();
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      shopify.toast.show("Feed URL copied");
    } catch {
      shopify.toast.show("Couldn't copy. Select the URL and copy it manually.", { isError: true });
    }
  };
  return (
    <div className="fs-list">
      {rows.map((r) => (
        <div key={r.country} className={`fs-row fs-row--static fs-ch-url${disabled ? " is-disabled" : ""}`}>
          <CountryFlag code={r.country} size={24} />
          <span className="fs-row__body">
            <s-text type="strong">{countryName(r.country)}</s-text>
            <code className="fs-ch-url__code">{disabled ? "Turn the feed on to get its URL" : r.url}</code>
          </span>
          <s-stack direction="inline" gap="small-200">
            <s-button icon="clipboard" disabled={disabled} onClick={() => copy(r.url)}>
              Copy
            </s-button>
            <s-button
              icon="download"
              variant="tertiary"
              accessibilityLabel={`Download the ${countryName(r.country)} feed`}
              disabled={disabled}
              href={`${r.url}${r.url.includes("?") ? "&" : "?"}download=1`}
              target="_blank"
            />
          </s-stack>
        </div>
      ))}
    </div>
  );
}

/** Target countries as toggle chips. None picked = the store's first target country. */
export function CountryChips({
  targets,
  value,
  onChange,
}: {
  targets: string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const picked = value.length ? value : targets.slice(0, 1);
  return (
    <div className="fs-ch-chips" role="group" aria-label="Countries">
      {targets.map((c) => {
        const on = picked.includes(c);
        return (
          <button
            key={c}
            type="button"
            className="fs-ch-chip"
            aria-pressed={on}
            onClick={() => {
              const next = on ? picked.filter((x) => x !== c) : [...picked, c];
              if (next.length) onChange(targets.filter((t) => next.includes(t)));
            }}
          >
            <CountryFlag code={c} size={18} />
            {countryName(c)}
            {on && <s-icon type="check" size="small" />}
          </button>
        );
      })}
    </div>
  );
}

/** UTM fields stacked, with a live example of the product link they produce. */
export function UtmFields({ value, onChange }: { value: ChannelUtm; onChange: (next: ChannelUtm) => void }) {
  const set = (key: keyof ChannelUtm) => (e: Event) =>
    onChange({ ...value, [key]: (e.currentTarget as HTMLInputElement).value.slice(0, 100) });
  const tags = [
    value.source && `utm_source=${encodeURIComponent(value.source)}`,
    value.medium && `utm_medium=${encodeURIComponent(value.medium)}`,
    value.campaign && `utm_campaign=${encodeURIComponent(value.campaign)}`,
  ].filter(Boolean);
  return (
    <s-stack direction="block" gap="base">
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(140px, 1fr))" gap="small">
        <s-text-field label="Source" placeholder="Same as Google" value={value.source} onInput={set("source")} />
        <s-text-field label="Medium" placeholder="Same as Google" value={value.medium} onInput={set("medium")} />
        <s-text-field label="Campaign" placeholder="Same as Google" value={value.campaign} onInput={set("campaign")} />
      </s-grid>
      <div className="fs-ch-preview">
        <span className="fs-ch-preview__label">Product link</span>
        <code>
          …/products/silk-dress?variant=4401
          {tags.length ? <mark>&amp;{tags.join("&")}</mark> : <span className="fs-ch-preview__same"> + the Google feed&apos;s UTM tags</span>}
        </code>
      </div>
    </s-stack>
  );
}

const ITEM_FORMATS: { value: ChannelItemIdFormat; label: string; example: string }[] = [
  { value: "same", label: "Same as Google feed (recommended)", example: "As set in Settings > Integration" },
  { value: "variant", label: "Variant ID", example: "44012345678901" },
  { value: "shopify", label: "Shopify style", example: "shopify_US_8123456789_44012345678901" },
  { value: "product_variant", label: "Product and variant ID", example: "8123456789_44012345678901" },
  { value: "sku", label: "SKU", example: "DRESS-RED-M" },
  { value: "barcode", label: "Barcode (GTIN, UPC, EAN)", example: "0123456789012" },
];

const GROUP_FORMATS: { value: ChannelGroupIdFormat; label: string; example: string }[] = [
  { value: "same", label: "Same as Google feed (recommended)", example: "As set in Settings > Integration" },
  { value: "product", label: "Product ID", example: "8123456789" },
  { value: "shopify", label: "Shopify style", example: "shopify_US_8123456789" },
];

/** Item and group ID formats as two dropdowns, with what the ID will look like. */
export function IdFormatFields({
  value,
  onChange,
}: {
  value: Pick<ChannelSettings, "itemId" | "groupId">;
  onChange: (patch: Partial<Pick<ChannelSettings, "itemId" | "groupId">>) => void;
}) {
  const item = ITEM_FORMATS.find((f) => f.value === value.itemId) ?? ITEM_FORMATS[0];
  const group = GROUP_FORMATS.find((f) => f.value === value.groupId) ?? GROUP_FORMATS[0];
  return (
    <s-stack direction="block" gap="base">
      <s-grid gridTemplateColumns="repeat(auto-fit, minmax(200px, 1fr))" gap="small">
        <Dropdown
          label="Item ID"
          value={value.itemId}
          options={ITEM_FORMATS.map((f) => ({ value: f.value, label: f.label, hint: f.example }))}
          onChange={(v) => onChange({ itemId: v as ChannelItemIdFormat })}
          width="340px"
        />
        <Dropdown
          label="Group ID"
          value={value.groupId}
          options={GROUP_FORMATS.map((f) => ({ value: f.value, label: f.label, hint: f.example }))}
          onChange={(v) => onChange({ groupId: v as ChannelGroupIdFormat })}
          width="340px"
        />
      </s-grid>
      <div className="fs-ch-preview">
        <span className="fs-ch-preview__label">Example</span>
        <code>
          id <mark>{item.value === "same" ? "same as Google" : item.example}</mark> · group{" "}
          <mark>{group.value === "same" ? "same as Google" : group.example}</mark>
        </code>
      </div>
    </s-stack>
  );
}

const COMMON_COLUMNS = ["id", "title", "description", "link", "image_link", "price", "sale_price", "availability", "brand", "gtin"];

/** Custom feed columns: Google's standard set, or the merchant's own list (field + name, in order). */
export function ColumnsEditor({ value, onChange }: { value: CustomColumn[]; onChange: (next: CustomColumn[]) => void }) {
  const own = value.length > 0;
  const fill = (fields: string[]) => onChange(fields.map((f) => ({ field: f, name: f })));
  const set = (i: number, patch: Partial<CustomColumn>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <s-stack direction="block" gap="small">
      <div className="fs-segmented" role="radiogroup" aria-label="Columns" tabIndex={-1} onKeyDown={arrowNav}>
        <button type="button" role="radio" aria-checked={!own} onClick={() => onChange([])}>
          Standard columns
        </button>
        <button type="button" role="radio" aria-checked={own} onClick={() => !own && fill(COMMON_COLUMNS)}>
          My own columns
        </button>
      </div>
      {!own ? (
        <s-text color="subdued">Google&apos;s format with every value. Right for most platforms.</s-text>
      ) : (
        <>
          <div className="fs-cols">
            {value.map((c, i) => (
              <div key={`${c.field}-${i}`} className="fs-cols__row">
                <span className="fs-cols__n">{i + 1}</span>
                <Dropdown
                  label="Value"
                  labelHidden
                  value={c.field}
                  options={COLUMN_FIELDS}
                  onChange={(field) => set(i, { field, name: c.name === c.field ? field : c.name })}
                  width="240px"
                />
                <s-text-field
                  label="Column name"
                  labelAccessibilityVisibility="exclusive"
                  value={c.name}
                  onInput={(e) => set(i, { name: e.currentTarget.value })}
                  onBlur={(e) => set(i, { name: cleanColumnName(e.currentTarget.value) || c.field })}
                />
                <span className="fs-cols__tools">
                  <s-button variant="tertiary" icon="arrow-up" accessibilityLabel="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
                  <s-button variant="tertiary" icon="arrow-down" accessibilityLabel="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)} />
                  <s-button variant="tertiary" icon="x" accessibilityLabel="Remove column" disabled={value.length === 1} onClick={() => onChange(value.filter((_, j) => j !== i))} />
                </span>
              </div>
            ))}
          </div>
          <s-stack direction="inline" gap="small">
            <s-button
              icon="plus"
              disabled={value.length >= MAX_COLUMNS}
              onClick={() => {
                const next = COLUMN_FIELDS.find((f) => !value.some((c) => c.field === f.value))?.value ?? "custom_label_0";
                onChange([...value, { field: next, name: next }]);
              }}
            >
              Add column
            </s-button>
            <s-button variant="tertiary" onClick={() => fill(COMMON_COLUMNS)}>
              Start with common columns
            </s-button>
          </s-stack>
          <div className="fs-ch-preview">
            <span className="fs-ch-preview__label">First line of the file</span>
            <code>{value.map((c) => c.name).join(",")}</code>
          </div>
        </>
      )}
    </s-stack>
  );
}
