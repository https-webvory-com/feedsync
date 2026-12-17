import { useState } from "react";
import { Dropdown } from "../../components/Dropdown";
import type { EditableField } from "../../lib/feed/editable";
import { EDIT_FIELDS } from "./EditForGoogle";

export const BULK_EDIT_MODAL_ID = "bulk-edit-modal";

type Mode = "set" | "clear";
interface Row {
  field: EditableField;
  mode: Mode;
  value: string;
}

export interface BulkEditChange {
  set: Partial<Record<EditableField, string>>;
  clear: EditableField[];
}

export interface BulkEditModalProps {
  /** Variants the edit applies to. */
  variantCount: number;
  productCount: number | null;
  saving: boolean;
  onSave: (change: BulkEditChange) => void;
}

const MAX_ROWS = 10;
const fieldInfo = (field: EditableField) => EDIT_FIELDS.find((f) => f.field === field)!;
const firstRow = (): Row => ({ field: "gender", mode: "set", value: "" });

/**
 * Products > select > Edit for Google: set the same values on many variants at once, or remove
 * earlier edits so they follow Shopify again. Shopify itself is never changed.
 */
export function BulkEditModal({ variantCount, productCount, saving, onSave }: BulkEditModalProps) {
  const [rows, setRows] = useState<Row[]>(() => [firstRow()]);

  const setRow = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  const used = new Set(rows.map((r) => r.field));
  const valid = rows.length > 0 && rows.every((r) => r.mode === "clear" || r.value.trim() !== "");
  const variants = `${variantCount.toLocaleString("en-US")} ${variantCount === 1 ? "variant" : "variants"}`;
  const scope = productCount === null ? variants : `${variants} (${productCount.toLocaleString("en-US")} ${productCount === 1 ? "product" : "products"})`;

  const save = () => {
    const change: BulkEditChange = { set: {}, clear: [] };
    for (const r of rows) {
      if (r.mode === "clear") change.clear.push(r.field);
      else change.set[r.field] = r.value.trim();
    }
    onSave(change);
    setRows([firstRow()]);
  };

  return (
    <s-modal id={BULK_EDIT_MODAL_ID} heading="Edit for Google" size="large">
      <s-stack direction="block" gap="base">
        <s-text color="subdued">
          Changes what Google gets for {scope}. Your products in Shopify stay as they are.
        </s-text>

        <div className="fs-rule-block">
          {rows.map((r, i) => {
            const info = fieldInfo(r.field);
            return (
              <div key={i} className="fs-rule-row">
                <Dropdown
                  label="Field"
                  labelHidden
                  value={r.field}
                  options={EDIT_FIELDS.filter((f) => f.field === r.field || !used.has(f.field)).map((f) => ({
                    value: f.field,
                    label: f.label,
                  }))}
                  onChange={(field) => setRow(i, { field: field as EditableField, value: "" })}
                />
                <Dropdown
                  label="Change"
                  labelHidden
                  searchable={false}
                  value={r.mode}
                  options={[
                    { value: "set", label: "Set to" },
                    { value: "clear", label: "Remove my edit" },
                  ]}
                  onChange={(mode) => setRow(i, { mode: mode as Mode })}
                />
                {r.mode === "clear" ? (
                  <s-text color="subdued">Goes back to the Shopify value</s-text>
                ) : info.kind === "choice" ? (
                  <Dropdown
                    label="Value"
                    labelHidden
                    searchable={false}
                    value={r.value}
                    placeholder="Choose"
                    options={(info.options ?? []).map((o) => ({ value: o, label: o }))}
                    onChange={(value) => setRow(i, { value })}
                  />
                ) : (
                  <s-text-field
                    label="Value"
                    labelAccessibilityVisibility="exclusive"
                    value={r.value}
                    maxLength={info.max ?? 500}
                    placeholder={info.help ? undefined : "New value"}
                    onInput={(e) => setRow(i, { value: e.currentTarget.value })}
                  />
                )}
                {rows.length > 1 ? (
                  <s-button
                    variant="tertiary"
                    icon="x"
                    accessibilityLabel={`Remove ${info.label}`}
                    onClick={() => setRows((all) => all.filter((_, j) => j !== i))}
                  />
                ) : (
                  <span />
                )}
              </div>
            );
          })}
          {rows.length < MAX_ROWS && (
            <span>
              <s-button
                variant="tertiary"
                icon="plus"
                onClick={() => {
                  const next = EDIT_FIELDS.find((f) => !used.has(f.field));
                  if (next) setRows((all) => [...all, { field: next.field, mode: "set", value: "" }]);
                }}
              >
                Another field
              </s-button>
            </span>
          )}
        </div>

        <s-text color="subdued">
          Tip: to fill only empty values on many products, use a feed rule with &quot;Fill if empty&quot; in Settings &gt;
          Product customization &gt; Feed rules.
        </s-text>
      </s-stack>

      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!valid}
        loading={saving}
        commandFor={BULK_EDIT_MODAL_ID}
        command="--hide"
        onClick={save}
      >
        Update {variants}
      </s-button>
      <s-button slot="secondary-actions" commandFor={BULK_EDIT_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}
