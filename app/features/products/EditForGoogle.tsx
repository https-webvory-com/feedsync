import { useState } from "react";
import { Dropdown } from "../../components/Dropdown";
import { arrowNav } from "../../components/a11y";
import type { EditableField } from "../../lib/feed/editable";
import { AGE_GROUPS, GENDERS, SIZE_SYSTEMS } from "../../lib/feed/apparel";

export const EDIT_MODAL_ID = "edit-for-google-modal";

type Kind = "text" | "long" | "choice";
export const EDIT_FIELDS: { field: EditableField; label: string; kind: Kind; options?: string[]; help?: string; max?: number }[] = [
  { field: "title", label: "Title", kind: "text", max: 150, help: "30–150 characters. Brand, type, color and size help it rank." },
  { field: "description", label: "Description", kind: "long", max: 5000 },
  { field: "brand", label: "Brand", kind: "text" },
  { field: "gtin", label: "GTIN (barcode)", kind: "text" },
  { field: "mpn", label: "MPN", kind: "text" },
  { field: "identifier_exists", label: "Identifier exists", kind: "choice", options: ["yes", "no"], help: "No: own-brand or handmade, no GTIN or MPN." },
  { field: "google_product_category", label: "Google category", kind: "text", help: "A category ID like 2271, or a path like Apparel & Accessories > Clothing > Dresses." },
  { field: "product_type", label: "Product type", kind: "text" },
  { field: "condition", label: "Condition", kind: "choice", options: ["new", "refurbished", "used"] },
  { field: "color", label: "Color", kind: "text" },
  { field: "size", label: "Size", kind: "text", help: "One size, like M or 12. Never N/A or a list." },
  { field: "material", label: "Material", kind: "text" },
  { field: "pattern", label: "Pattern", kind: "text" },
  { field: "gender", label: "Gender", kind: "choice", options: [...GENDERS] },
  { field: "age_group", label: "Age group", kind: "choice", options: [...AGE_GROUPS] },
  { field: "size_system", label: "Size system", kind: "choice", options: [...SIZE_SYSTEMS] },
  { field: "size_type", label: "Size type", kind: "text", help: "Up to two: regular, petite, plus, tall, big, maternity. Like petite,plus." },
  { field: "custom_label_0", label: "Custom label 0", kind: "text" },
  { field: "custom_label_1", label: "Custom label 1", kind: "text" },
  { field: "custom_label_2", label: "Custom label 2", kind: "text" },
  { field: "custom_label_3", label: "Custom label 3", kind: "text" },
  { field: "custom_label_4", label: "Custom label 4", kind: "text" },
];

const FIELDS_SHOWN_FIRST: EditableField[] = [
  "title",
  "brand",
  "gtin",
  "google_product_category",
  "color",
  "size",
  "gender",
  "age_group",
  "size_system",
  "size_type",
];

export interface EditVariant {
  itemId: string;
  name: string;
  values: Record<EditableField, string>;
  base: Record<EditableField, string>;
  edited: EditableField[];
}

export interface EditForGoogleProps {
  variant: EditVariant;
  /** Every variant of the product (for "apply to all"). */
  allItemIds: string[];
  saving: boolean;
  onSave: (change: { itemIds: string[]; set: Partial<Record<EditableField, string>>; clear: EditableField[] }) => void;
}

/**
 * Edit for Google: change what Google gets for one variant or all of them, without touching Shopify.
 * A value equal to Shopify's (or emptied) is cleared, so the variant follows Shopify again.
 */
export function EditForGoogle({ variant, allItemIds, saving, onSave }: EditForGoogleProps) {
  const [draft, setDraft] = useState<Record<EditableField, string>>(variant.values);
  const [scope, setScope] = useState<"one" | "all">("one");
  const [more, setMore] = useState(false);
  const [forKey, setForKey] = useState(variant.itemId);

  // A new variant (or fresh data after saving) resets the form.
  const key = `${variant.itemId}|${JSON.stringify(variant.values)}`;
  if (key !== forKey) {
    setForKey(key);
    setDraft(variant.values);
  }

  const changed = EDIT_FIELDS.filter((f) => draft[f.field].trim() !== variant.values[f.field].trim());
  const set = (field: EditableField, value: string) => setDraft((d) => ({ ...d, [field]: value }));

  const save = () => {
    const toSet: Partial<Record<EditableField, string>> = {};
    const clear: EditableField[] = [];
    for (const f of changed) {
      const value = draft[f.field].trim();
      // Back to Shopify's value, or emptied: drop the edit.
      if (!value || value === variant.base[f.field].trim()) clear.push(f.field);
      else toSet[f.field] = value;
    }
    onSave({ itemIds: scope === "all" ? allItemIds : [variant.itemId], set: toSet, clear });
  };

  const visible = more ? EDIT_FIELDS : EDIT_FIELDS.filter((f) => FIELDS_SHOWN_FIRST.includes(f.field) || variant.edited.includes(f.field));

  return (
    <s-modal id={EDIT_MODAL_ID} heading={`Edit for Google · ${variant.name}`} size="large">
      <s-stack direction="block" gap="base">
        <s-text color="subdued">Only what Google gets changes. Your product in Shopify stays as it is.</s-text>
        {allItemIds.length > 1 && (
          <div className="fs-segmented" role="radiogroup" aria-label="Apply changes to" tabIndex={-1} onKeyDown={arrowNav}>
            <button type="button" role="radio" aria-checked={scope === "one"} onClick={() => setScope("one")}>
              This variant
            </button>
            <button type="button" role="radio" aria-checked={scope === "all"} onClick={() => setScope("all")}>
              All {allItemIds.length} variants
            </button>
          </div>
        )}

        <div className="fs-edit-grid">
          {visible.map((f) => {
            const isEdited = variant.edited.includes(f.field);
            const head = (
              <span className="fs-edit-field__head">
                {isEdited && <span className="fs-edit-tag">Edited</span>}
                {isEdited && (
                  <button type="button" className="fs-edit-reset" onClick={() => set(f.field, variant.base[f.field])}>
                    Use Shopify value
                  </button>
                )}
              </span>
            );
            return (
              <div key={f.field} className={`fs-edit-field${f.kind === "long" ? " fs-edit-field--wide" : ""}`}>
                {f.kind === "choice" ? (
                  <Dropdown
                    label={f.label}
                    value={draft[f.field]}
                    placeholder="Not set"
                    options={[{ value: "", label: "Not set" }, ...(f.options ?? []).map((o) => ({ value: o, label: o[0].toUpperCase() + o.slice(1) }))]}
                    onChange={(v) => set(f.field, v)}
                    searchable={false}
                  />
                ) : f.kind === "long" ? (
                  <s-text-area
                    label={f.label}
                    rows={4}
                    maxLength={f.max}
                    value={draft[f.field]}
                    onInput={(e) => set(f.field, e.currentTarget.value)}
                  />
                ) : (
                  <s-text-field
                    label={f.label}
                    maxLength={f.max ?? 500}
                    details={f.help}
                    value={draft[f.field]}
                    onInput={(e) => set(f.field, e.currentTarget.value)}
                  />
                )}
                {f.max && f.kind !== "choice" && (
                  <span className={`fs-edit-count${draft[f.field].length > f.max * 0.95 ? " is-near" : ""}`}>
                    {draft[f.field].length} / {f.max}
                  </span>
                )}
                {head}
              </div>
            );
          })}
        </div>
        <button type="button" className="fs-pd-more fs-edit-more" onClick={() => setMore((m) => !m)}>
          {more ? "Show fewer fields" : `Show all ${EDIT_FIELDS.length} fields`}
        </button>
      </s-stack>
      <s-button
        slot="primary-action"
        variant="primary"
        disabled={changed.length === 0}
        loading={saving}
        commandFor={EDIT_MODAL_ID}
        command="--hide"
        onClick={save}
      >
        {changed.length ? `Save ${changed.length} ${changed.length === 1 ? "change" : "changes"}` : "Save"}
      </s-button>
      <s-button slot="secondary-actions" commandFor={EDIT_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}
