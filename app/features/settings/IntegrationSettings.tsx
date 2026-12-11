import { useState } from "react";
import {
  GROUP_ID_FORMATS,
  ITEM_ID_FORMATS,
  REVIEWS_APPS,
  cleanHeadlessUrl,
  productLink,
  type GroupIdFormat,
  type IntegrationSettings,
  type ItemIdFormat,
} from "../../lib/feed/integrations";
import type { FeedSettings } from "../../lib/feed/settings";
import { Dropdown } from "../../components/Dropdown";
import type { Tone } from "../../components/ui";
import { ChoiceCards, SwitchRow } from "./controls";
import { SettingsCard } from "./SettingsCard";

const HEADLESS_HELP = "https://shopify.dev/docs/storefronts/headless";
const RATINGS_HELP = "https://support.google.com/merchants/answer/14620732";
const FLOW_HELP = "https://help.shopify.com/manual/shopify-flow";

type Props = { value: FeedSettings; onChange: (patch: Partial<FeedSettings>) => void };

function useIntegrations({ value, onChange }: Props) {
  const s = value.integrations;
  return [s, (patch: Partial<IntegrationSettings>) => onChange({ integrations: { ...s, ...patch } })] as const;
}

/** Integration > Headless store: send Google to the merchant's own storefront instead of Shopify's. */
export function HeadlessSettings(props: Props) {
  const [s, set] = useIntegrations(props);
  const [on, setOn] = useState(!!s.headlessUrl);
  const [urlInput, setUrlInput] = useState(s.headlessUrl);
  const cleaned = cleanHeadlessUrl(urlInput);
  const example = productLink(
    { headlessUrl: s.headlessUrl || "https://shop.example.com", headlessPath: s.headlessPath },
    "",
    { handle: "silk-dress", productId: "8123456789", variantId: "44012345678901", hasVariants: true },
  );

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="headless"
        icon="globe"
        tone="info"
        heading="Headless storefront"
        description="Built your store with Hydrogen or another framework? Send shoppers from Google to it."
        learnMore={HEADLESS_HELP}
      >
        <SwitchRow
          label="My store uses a headless storefront"
          description={on ? "Product links in the feed use the address below." : "Product links go to your Shopify store."}
          icon="globe"
          tone="info"
          checked={on}
          onChange={(next) => {
            setOn(next);
            if (!next) set({ headlessUrl: "" });
            else if (cleaned) set({ headlessUrl: cleaned });
          }}
        />
        {on && (
          <>
            <s-grid gridTemplateColumns="1fr 1fr" gap="base">
              <s-url-field
                label="Storefront address"
                placeholder="https://shop.example.com"
                value={urlInput}
                error={urlInput && !cleaned ? "Use a full https address, like https://shop.example.com" : undefined}
                onInput={(e) => {
                  setUrlInput(e.currentTarget.value);
                  const next = cleanHeadlessUrl(e.currentTarget.value);
                  if (next) set({ headlessUrl: next });
                }}
              />
              <s-text-field
                label="Product path"
                details="Use {handle}, {product_id} or {variant_id}"
                value={s.headlessPath}
                onInput={(e) => set({ headlessPath: e.currentTarget.value })}
              />
            </s-grid>
            <div className="fs-example">
              <span className="fs-example__label">Example link</span>
              <code>{example}</code>
            </div>
          </>
        )}
      </SettingsCard>
    </div>
  );
}

const ITEM_META: Record<ItemIdFormat, { icon: string; tone: Tone }> = {
  variant: { icon: "variant", tone: "info" },
  shopify: { icon: "store", tone: "success" },
  product_variant: { icon: "product", tone: "magic" },
  sku: { icon: "barcode", tone: "warning" },
  barcode: { icon: "barcode", tone: "info" },
};
const GROUP_META: Record<GroupIdFormat, { icon: string; tone: Tone }> = {
  product: { icon: "product", tone: "info" },
  shopify: { icon: "store", tone: "success" },
  sku: { icon: "barcode", tone: "warning" },
};

/** Integration > Product reviews: match feed IDs to the reviews app so Google shows star ratings. */
export function ReviewsSettings(props: Props) {
  const [s, set] = useIntegrations(props);
  const app = REVIEWS_APPS.find((a) => a.value === s.reviewsApp);
  const matches = !app || (app.itemId === s.itemId && app.groupId === s.groupId);

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="reviews"
        icon="star"
        tone="warning"
        heading="Star ratings on Google"
        description="Your reviews app sends ratings to Google. Pick it and we match the product IDs it uses."
        learnMore={RATINGS_HELP}
      >
        <div className="fs-field-narrow">
          <Dropdown
            label="Reviews app"
            icon="star"
            value={s.reviewsApp}
            placeholder="Choose your reviews app"
            searchable={false}
            options={REVIEWS_APPS.map((a) => ({
              value: a.value,
              label: a.label,
              hint: a.value === "other" ? "Keeps the default IDs" : undefined,
            }))}
            onChange={(v) => {
              const pick = REVIEWS_APPS.find((a) => a.value === v);
              if (pick) set({ reviewsApp: pick.value, itemId: pick.itemId, groupId: pick.groupId });
            }}
          />
        </div>
        {app && app.value !== "other" && (
          <s-banner tone={matches ? "success" : "warning"}>
            {matches
              ? `IDs are set for ${app.label}. Save to update your feed.`
              : `${app.label} matches on different IDs than the ones chosen below.`}
          </s-banner>
        )}
      </SettingsCard>

      <SettingsCard
        id="item-id"
        icon="hashtag"
        tone="info"
        heading="Item ID"
        description="One per variant. Changing it makes Google see new products, so their history restarts."
      >
        <ChoiceCards
          label="Item ID format"
          value={s.itemId}
          onChange={(itemId) => set({ itemId })}
          options={ITEM_ID_FORMATS.map((f) => ({
            value: f.value,
            label: f.label,
            description: f.example,
            ...ITEM_META[f.value],
            recommended: f.value === "variant",
          }))}
        />
        {(s.itemId === "sku" || s.itemId === "barcode") && (
          <s-text color="subdued">Variants without a {s.itemId === "sku" ? "SKU" : "barcode"}, or with a repeated one, keep the variant ID.</s-text>
        )}
      </SettingsCard>

      <SettingsCard id="group-id" icon="collection" tone="magic" heading="Group ID" description="Joins the variants of one product.">
        <ChoiceCards
          label="Group ID format"
          value={s.groupId}
          onChange={(groupId) => set({ groupId })}
          options={GROUP_ID_FORMATS.map((f) => ({
            value: f.value,
            label: f.label,
            description: f.example,
            ...GROUP_META[f.value],
            recommended: f.value === "product",
          }))}
        />
      </SettingsCard>
    </div>
  );
}

/** Integration > Shopify Flow: our two Flow actions and their on/off switch. */
export function FlowSettings(props: Props) {
  const [s, set] = useIntegrations(props);
  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="flow"
        icon="automation"
        tone="success"
        heading="Shopify Flow"
        description="Include or exclude products automatically, for example when stock runs low or a tag is added."
        learnMore={FLOW_HELP}
      >
        <SwitchRow
          label={s.flowEnabled ? "Flow actions are on" : "Flow actions are off"}
          description={s.flowEnabled ? "Workflows can change your feed." : "Workflows still run, but leave your feed alone."}
          icon="automation"
          tone="success"
          checked={s.flowEnabled}
          onChange={(flowEnabled) => set({ flowEnabled })}
        />
        <div className="fs-flow-actions">
          {[
            { name: "Include in Google feed", desc: "Puts a product back in the feed", icon: "plus-circle", tone: "success" },
            { name: "Exclude from Google feed", desc: "Keeps a product out of the feed", icon: "minus-circle", tone: "critical" },
          ].map((a) => (
            <div key={a.name} className={`fs-flow-action fs-tone-${a.tone}`}>
              <s-icon type={a.icon as "plus-circle"} />
              <span className="fs-flow-action__text">
                <span className="fs-flow-action__name">{a.name}</span>
                <span className="fs-flow-action__desc">{a.desc}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="fs-card-actions">
          <s-button icon="external" href="shopify://admin/apps/flow" target="_blank">
            Open Shopify Flow
          </s-button>
        </div>
      </SettingsCard>
    </div>
  );
}
