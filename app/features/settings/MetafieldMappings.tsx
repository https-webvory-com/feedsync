import { useState } from "react";
import {
  GOOGLE_ATTRIBUTES,
  MAX_MAPPINGS,
  attributeLabel,
  type MetafieldMapping,
  type MetafieldSource,
} from "../../lib/feed/customization";
import { Dropdown } from "../../components/Dropdown";
import { ShopifySyncButton } from "../../components/ShopifySyncButton";
import { SettingsCard } from "./SettingsCard";
import { arrowNav } from "../../components/a11y";

const MAPPING_MODAL_ID = "metafield-mapping-modal";
const MANUAL = "__manual";
const HELP_URL = "https://help.shopify.com/manual/custom-data/metafields";

type Owner = MetafieldMapping["owner"];
type Draft = Omit<MetafieldMapping, "id"> & { id?: string };

const blank = (): Draft => ({ owner: "product", namespace: "", key: "", name: "", attribute: "" });
const sourceKey = (s: { namespace: string; key: string }) => `${s.namespace}.${s.key}`;
const isMetaobject = (type: string | undefined) => !!type && type.includes("metaobject_reference");
const KEY = /^[A-Za-z0-9_-]{1,64}$/;

export interface MetafieldMappingsProps {
  mappings: MetafieldMapping[];
  /** Metafield definitions from Shopify; null until loaded. */
  sources: MetafieldSource[] | null;
  loadingSources: boolean;
  metaobjectsAllowed: boolean;
  /** "save" or "delete:<id>" while sending. */
  pending: string | null;
  onLoadSources: () => void;
  onAllowMetaobjects: () => void;
  onSave: (mapping: Draft) => void;
  onDelete: (id: string) => void;
}

/** Settings > Product customization > Metafields: copy metafield (and metaobject) values into Google attributes. */
export function MetafieldMappings(p: MetafieldMappingsProps) {
  const [draft, setDraft] = useState<Draft>(blank);
  const [manual, setManual] = useState(false);
  const [filter, setFilter] = useState<"all" | Owner>("all");
  const shown = p.mappings.filter((m) => filter === "all" || m.owner === filter);

  const open = (mapping?: MetafieldMapping) => {
    setDraft(mapping ? { ...mapping } : blank());
    setManual(!!mapping && !!p.sources && !p.sources.some((s) => s.owner === mapping.owner && sourceKey(s) === sourceKey(mapping)));
    if (!p.sources && !p.loadingSources) p.onLoadSources();
  };

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="metafields"
        icon="database"
        tone="info"
        heading="Metafields & metaobjects"
        description="Send values you keep in Shopify metafields, like material or age group, to Google."
        learnMore={HELP_URL}
      >
        <div className="fs-card-actions">
          <ShopifySyncButton loading={p.loadingSources} onClick={p.onLoadSources}>
            Sync metafields
          </ShopifySyncButton>
          <s-button
            variant="primary"
            icon="plus"
            disabled={p.mappings.length >= MAX_MAPPINGS}
            commandFor={MAPPING_MODAL_ID}
            command="--show"
            onClick={() => open()}
          >
            Add metafield
          </s-button>
        </div>
        {!p.metaobjectsAllowed && (
          <div className="fs-value-row">
            <span className="fs-value-row__text">
              <s-text>Metaobjects need permission</s-text>
              <s-text color="subdued">Only asked if you use metaobjects. Read access only.</s-text>
            </span>
            <s-button onClick={p.onAllowMetaobjects}>Allow metaobjects</s-button>
          </div>
        )}
      </SettingsCard>

      {p.mappings.length > 0 ? (
        <div className="fs-map-list">
          <div className="fs-segmented" role="tablist" tabIndex={-1} onKeyDown={arrowNav} aria-label="Show">
            {(["all", "product", "variant"] as const).map((f) => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "product" ? "Products" : "Variants"}
              </button>
            ))}
          </div>
          {shown.map((m) => (
            <div key={m.id} className="fs-map">
              <span className="fs-map__source">
                <span className="fs-map__name">
                  {m.name}
                  <span className="fs-pill">{m.owner === "product" ? "Product" : "Variant"}</span>
                </span>
                <span className="fs-map__key">
                  {sourceKey(m)}
                  {m.metaobjectField ? ` → ${m.metaobjectField}` : ""}
                </span>
              </span>
              <s-icon type="arrow-right" tone="neutral" />
              <span className="fs-map__target">{attributeLabel(m.attribute)}</span>
              <s-button
                variant="tertiary"
                icon="edit"
                accessibilityLabel={`Edit ${m.name}`}
                commandFor={MAPPING_MODAL_ID}
                command="--show"
                onClick={() => open(m)}
              />
              <s-button
                variant="tertiary"
                tone="critical"
                icon="delete"
                accessibilityLabel={`Remove ${m.name}`}
                loading={p.pending === `delete:${m.id}`}
                onClick={() => p.onDelete(m.id)}
              />
            </div>
          ))}
          {shown.length === 0 && (
            <s-text color="subdued">No {filter === "product" ? "product" : "variant"} metafields mapped.</s-text>
          )}
        </div>
      ) : (
        <SettingsCard
          id="metafields-empty"
          icon="arrow-right"
          tone="magic"
          heading="No metafields mapped yet"
          description="Add one to fill a Google attribute from Shopify. Variant values win over product values."
        />
      )}

      <MappingModal
        draft={draft}
        onChange={setDraft}
        manual={manual}
        onManual={setManual}
        sources={p.sources}
        loading={p.loadingSources}
        metaobjectsAllowed={p.metaobjectsAllowed}
        saving={p.pending === "save"}
        onSave={p.onSave}
      />
    </div>
  );
}

function MappingModal({
  draft,
  onChange,
  manual,
  onManual,
  sources,
  loading,
  metaobjectsAllowed,
  saving,
  onSave,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
  manual: boolean;
  onManual: (m: boolean) => void;
  sources: MetafieldSource[] | null;
  loading: boolean;
  metaobjectsAllowed: boolean;
  saving: boolean;
  onSave: (d: Draft) => void;
}) {
  const ownSources = (sources ?? []).filter((s) => s.owner === draft.owner);
  const source = ownSources.find((s) => sourceKey(s) === sourceKey(draft));
  const metaobject = !manual && isMetaobject(source?.type);
  const valid =
    KEY.test(draft.namespace) &&
    KEY.test(draft.key) &&
    draft.attribute !== "" &&
    (!metaobject || !source?.metaobjectFields || !!draft.metaobjectField);

  const pickSource = (value: string) => {
    if (value === MANUAL) {
      onManual(true);
      onChange({ ...draft, namespace: "", key: "", name: "", metaobjectField: undefined });
      return;
    }
    const s = ownSources.find((x) => sourceKey(x) === value);
    if (s) onChange({ ...draft, namespace: s.namespace, key: s.key, name: s.name, metaobjectField: undefined });
  };

  return (
    <s-modal id={MAPPING_MODAL_ID} heading={draft.id ? "Edit metafield" : "Add metafield"}>
      <s-stack direction="block" gap="base">
        <div className="fs-segmented" role="radiogroup" tabIndex={-1} onKeyDown={arrowNav} aria-label="Metafield belongs to">
          {(["product", "variant"] as const).map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={draft.owner === o}
              onClick={() => onChange({ ...draft, owner: o, namespace: "", key: "", name: "", metaobjectField: undefined })}
            >
              {o === "product" ? "Product metafield" : "Variant metafield"}
            </button>
          ))}
        </div>

        {manual ? (
          <s-stack direction="block" gap="small">
            <s-grid gridTemplateColumns="1fr 1fr" gap="small">
              <s-text-field
                label="Namespace"
                placeholder="custom"
                value={draft.namespace}
                onInput={(e) => onChange({ ...draft, namespace: e.currentTarget.value.trim() })}
              />
              <s-text-field
                label="Key"
                placeholder="material"
                value={draft.key}
                onInput={(e) => onChange({ ...draft, key: e.currentTarget.value.trim(), name: "" })}
              />
            </s-grid>
            <span>
              <s-button variant="tertiary" onClick={() => onManual(false)}>
                Choose from the list instead
              </s-button>
            </span>
          </s-stack>
        ) : loading && !sources ? (
          <s-stack direction="inline" gap="small" alignItems="center">
            <s-spinner accessibilityLabel="Loading metafields" size="base" />
            <s-text color="subdued">Loading your metafields…</s-text>
          </s-stack>
        ) : (
          <Dropdown
            label="Shopify metafield"
            value={source ? sourceKey(source) : ""}
            placeholder="Choose a metafield"
            searchable
            options={[
              ...ownSources.map((s) => ({ value: sourceKey(s), label: s.name, hint: `${sourceKey(s)} · ${s.type}` })),
              { value: MANUAL, label: "Not listed? Enter namespace and key", hint: "For metafields without a definition" },
            ]}
            onChange={pickSource}
          />
        )}

        {metaobject &&
          (source?.metaobjectFields ? (
            <Dropdown
              label={`${source.metaobjectName ?? "Metaobject"} field`}
              value={draft.metaobjectField ?? ""}
              placeholder="Choose the field to send"
              searchable={false}
              options={source.metaobjectFields.map((f) => ({ value: f.key, label: f.name, hint: f.key }))}
              onChange={(metaobjectField) => onChange({ ...draft, metaobjectField })}
            />
          ) : (
            <s-banner tone="info">
              {metaobjectsAllowed
                ? "Sync metafields to load this metaobject's fields."
                : "This metafield points to a metaobject. Allow metaobjects to pick which field to send."}
            </s-banner>
          ))}

        <Dropdown
          label="Google attribute"
          value={draft.attribute}
          placeholder="Choose an attribute"
          options={GOOGLE_ATTRIBUTES.map((g) => ({ value: g.value, label: g.label, hint: g.value }))}
          onChange={(attribute) => onChange({ ...draft, attribute })}
        />
      </s-stack>
      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!valid}
        loading={saving}
        commandFor={MAPPING_MODAL_ID}
        command="--hide"
        onClick={() => onSave({ ...draft, name: draft.name || sourceKey(draft) })}
      >
        Save
      </s-button>
      <s-button slot="secondary-actions" commandFor={MAPPING_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}
