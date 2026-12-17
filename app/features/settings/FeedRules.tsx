import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import {
  ACTION_TYPES,
  CONDITION_FIELDS,
  CONDITION_OPS,
  GOOGLE_ATTRIBUTES,
  LIST_OPS,
  MAX_CONDITIONS,
  MAX_RULES,
  RULE_TOKENS,
  describeActions,
  describeConditions,
} from "../../lib/feed/customization";
import type { Action, Condition, FeedRule } from "../../lib/feed/types";
import { Dropdown } from "../../components/Dropdown";
import { showModal } from "../../components/BrandButton";
import { IconTile } from "../../components/ui";
import { thumbnailUrl } from "../../lib/format";
import type { RulePreview } from "../../lib/feed.server";
import { SettingsCard } from "./SettingsCard";
import { SwitchRow } from "./controls";

const RULE_MODAL_ID = "feed-rule-modal";
const DELETE_RULE_MODAL_ID = "feed-rule-delete-modal";

const blankRule = (): FeedRule => ({
  name: "",
  enabled: true,
  conditions: [],
  actions: [{ field: "title", type: "suffix", value: "" }],
});

/** Starting points for a first rule. */
const TEMPLATES: { label: string; rule: FeedRule }[] = [
  {
    label: "Add brand to the end of titles",
    rule: { name: "Brand in title", enabled: true, conditions: [], actions: [{ field: "title", type: "suffix", value: "- {brand}" }] },
  },
  {
    label: "Label products under $50",
    rule: {
      name: "Budget label",
      enabled: true,
      conditions: [{ field: "price", op: "lt", value: "50" }],
      actions: [{ field: "custom_label_0", type: "set", value: "under-50" }],
    },
  },
  {
    label: "Fill gender from words in the title or description",
    rule: {
      name: "Women's products",
      enabled: true,
      match: "any",
      conditions: [
        { field: "title", op: "any_of", value: "women, womens, ladies, dress, gown" },
        { field: "description", op: "any_of", value: "women, ladies" },
      ],
      actions: [
        { field: "gender", type: "fill", value: "female" },
        { field: "age_group", type: "fill", value: "adult" },
      ],
    },
  },
  {
    label: "Kids' age group for a tag or collection",
    rule: {
      name: "Kids' products",
      enabled: true,
      match: "any",
      conditions: [
        { field: "tag", op: "any_of", value: "kids, girls, boys" },
        { field: "collection", op: "any_of", value: "kids, girls, boys" },
      ],
      actions: [{ field: "age_group", type: "fill", value: "kids" }],
    },
  },
];

export interface FeedRulesProps {
  rules: FeedRule[];
  enabled: boolean;
  /** What is being sent: "toggle-all", "save", or a rule id being switched/deleted. */
  pending: string | null;
  onToggleAll: (enabled: boolean) => void;
  onToggle: (id: string, enabled: boolean) => void;
  onSave: (rule: FeedRule) => void;
  onDelete: (id: string) => void;
}

/** Settings > Product customization > Feed rules: change feed values with simple if/then rules. */
export function FeedRules({ rules, enabled, pending, onToggleAll, onToggle, onSave, onDelete }: FeedRulesProps) {
  const [editing, setEditing] = useState<FeedRule>(blankRule);
  const [deleting, setDeleting] = useState<FeedRule | null>(null);
  const full = rules.length >= MAX_RULES;

  return (
    <div className="fs-settings-form">
      <SettingsCard
        id="rules"
        icon="code"
        tone="info"
        heading="Feed rules"
        description="Change titles, labels and other values for Google without editing Shopify."
        action={
          <s-button
            variant="primary"
            icon="plus"
            disabled={full}
            commandFor={RULE_MODAL_ID}
            command="--show"
            onClick={() => setEditing(blankRule())}
          >
            Add rule
          </s-button>
        }
      >
        <SwitchRow
          label={enabled ? "Rules are on" : "Rules are off"}
          description={enabled ? "Active rules apply on every sync." : "Your rules are kept but not applied."}
          icon="bolt"
          tone="success"
          checked={enabled}
          onChange={onToggleAll}
        />
      </SettingsCard>

      {rules.length === 0 ? (
        <SettingsCard id="rule-templates" icon="wand" tone="magic" heading="Start with a common rule" description="Pick one, check it, then save.">
          <div className="fs-template-list">
            {TEMPLATES.map((t) => (
              <button
                key={t.label}
                type="button"
                className="fs-template"
                onClick={() => {
                  setEditing(structuredClone(t.rule));
                  showModal(RULE_MODAL_ID);
                }}
              >
                <IconTile icon="plus" tone="magic" />
                <span className="fs-template__text">
                  <span className="fs-template__label">{t.label}</span>
                  <span className="fs-template__desc">
                    {describeConditions(t.rule)} → {describeActions(t.rule)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </SettingsCard>
      ) : (
        <div className={`fs-rule-list${enabled ? "" : " fs-rule-list--off"}`}>
          {rules.map((rule, i) => (
            <div key={rule.id} className="fs-rule">
              <button
                type="button"
                role="switch"
                aria-checked={rule.enabled !== false}
                aria-label={`${rule.enabled !== false ? "Turn off" : "Turn on"} ${rule.name || `rule ${i + 1}`}`}
                className="fs-switch fs-tone-success"
                disabled={pending === rule.id}
                onClick={() => onToggle(rule.id!, rule.enabled === false)}
              >
                <span className="fs-switch__knob" />
              </button>
              <span className="fs-rule__text">
                <span className="fs-rule__name">{rule.name || `Rule ${i + 1}`}</span>
                <span className="fs-rule__desc">
                  <b>If</b> {describeConditions(rule)} <b>then</b> {describeActions(rule)}
                </span>
              </span>
              <s-button
                variant="tertiary"
                icon="edit"
                accessibilityLabel={`Edit ${rule.name || `rule ${i + 1}`}`}
                commandFor={RULE_MODAL_ID}
                command="--show"
                onClick={() => setEditing(structuredClone(rule))}
              />
              <s-button
                variant="tertiary"
                tone="critical"
                icon="delete"
                accessibilityLabel={`Delete ${rule.name || `rule ${i + 1}`}`}
                loading={pending === `delete:${rule.id}`}
                commandFor={DELETE_RULE_MODAL_ID}
                command="--show"
                onClick={() => setDeleting(rule)}
              />
            </div>
          ))}
        </div>
      )}

      <RuleModal rule={editing} onChange={setEditing} saving={pending === "save"} onSave={onSave} />

      <s-modal id={DELETE_RULE_MODAL_ID} heading="Delete this rule?">
        <s-paragraph>
          {deleting ? `"${deleting.name || describeActions(deleting)}"` : "This rule"} stops changing your feed. This
          cannot be undone.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor={DELETE_RULE_MODAL_ID}
          command="--hide"
          onClick={() => deleting?.id && onDelete(deleting.id)}
        >
          Delete rule
        </s-button>
        <s-button slot="secondary-actions" commandFor={DELETE_RULE_MODAL_ID} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </div>
  );
}

const needsValue = (op: Condition["op"]) => CONDITION_OPS.find((o) => o.value === op)?.needsValue ?? true;

/** Add / edit a rule: optional conditions ("If"), then one or more actions ("Then"). */
function RuleModal({
  rule,
  onChange,
  saving,
  onSave,
}: {
  rule: FeedRule;
  onChange: (rule: FeedRule) => void;
  saving: boolean;
  onSave: (rule: FeedRule) => void;
}) {
  const setCondition = (i: number, patch: Partial<Condition>) =>
    onChange({ ...rule, conditions: rule.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const setAction = (i: number, patch: Partial<Action>) =>
    onChange({ ...rule, actions: rule.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  const valid =
    rule.actions.length > 0 &&
    rule.actions.every((a) => a.value.trim() !== "") &&
    rule.conditions.every((c) => !needsValue(c.op) || (c.value ?? "").trim() !== "");

  return (
    <s-modal id={RULE_MODAL_ID} heading={rule.id ? "Edit rule" : "Add rule"} size="large">
      <s-stack direction="block" gap="base">
        <s-text-field
          label="Rule name"
          placeholder="For example: Brand in title"
          value={rule.name}
          maxLength={80}
          onInput={(e) => onChange({ ...rule, name: e.currentTarget.value })}
        />

        <div className="fs-rule-block">
          <span className="fs-rule-block__head">
            <span className="fs-rule-block__title">If</span>
            {rule.conditions.length > 1 && (
              <span className="fs-ch-chips" role="group" aria-label="How conditions combine">
                {(
                  [
                    ["all", "All match (AND)"],
                    ["any", "Any matches (OR)"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className="fs-ch-chip"
                    aria-pressed={(rule.match ?? "all") === value}
                    onClick={() => onChange({ ...rule, match: value })}
                  >
                    {label}
                  </button>
                ))}
              </span>
            )}
          </span>
          {rule.conditions.length === 0 ? (
            <s-text color="subdued">All products</s-text>
          ) : (
            rule.conditions.map((c, i) => (
              <div key={i} className="fs-rule-row">
                <Dropdown
                  label="Field"
                  labelHidden
                  value={c.field}
                  options={CONDITION_FIELDS.map((f) => ({ value: f.value, label: f.label }))}
                  onChange={(field) => setCondition(i, { field })}
                />
                <Dropdown
                  label="Condition"
                  labelHidden
                  searchable={false}
                  value={c.op}
                  options={CONDITION_OPS.map((o) => ({ value: o.value, label: o.label }))}
                  onChange={(op) => setCondition(i, { op: op as Condition["op"], value: needsValue(op as Condition["op"]) ? (c.value ?? "") : undefined })}
                />
                {needsValue(c.op) ? (
                  <s-text-field
                    label="Value"
                    labelAccessibilityVisibility="exclusive"
                    placeholder={LIST_OPS.includes(c.op) ? "women, ladies, girls" : undefined}
                    value={c.value ?? ""}
                    onInput={(e) => setCondition(i, { value: e.currentTarget.value })}
                  />
                ) : (
                  <span />
                )}
                <s-button
                  variant="tertiary"
                  icon="x"
                  accessibilityLabel="Remove condition"
                  onClick={() => onChange({ ...rule, conditions: rule.conditions.filter((_, j) => j !== i) })}
                />
              </div>
            ))
          )}
          {rule.conditions.length < MAX_CONDITIONS && (
            <span>
              <s-button
                variant="tertiary"
                icon="plus"
                onClick={() => onChange({ ...rule, conditions: [...rule.conditions, { field: "title", op: "contains", value: "" }] })}
              >
                {rule.conditions.length ? (rule.match === "any" ? "Or another condition" : "And another condition") : "Only some products"}
              </s-button>
            </span>
          )}
          {rule.conditions.some((c) => LIST_OPS.includes(c.op)) && (
            <s-text color="subdued">Separate words with commas. Matching ignores upper and lower case.</s-text>
          )}
        </div>

        <div className="fs-rule-block">
          <span className="fs-rule-block__title">Then</span>
          {rule.actions.map((a, i) => (
            <div key={i} className="fs-rule-row">
              <Dropdown
                label="Action"
                labelHidden
                searchable={false}
                value={a.type === "template" ? "set" : a.type}
                options={ACTION_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                onChange={(type) => setAction(i, { type: type as Action["type"] })}
              />
              <Dropdown
                label="Attribute"
                labelHidden
                value={a.field}
                options={GOOGLE_ATTRIBUTES.map((g) => ({ value: g.value, label: g.label }))}
                onChange={(field) => setAction(i, { field })}
              />
              <s-text-field
                label="Value"
                labelAccessibilityVisibility="exclusive"
                placeholder={a.field === "gender" ? "female, male or unisex" : a.field === "age_group" ? "adult, kids, toddler, infant, newborn" : "Text, or {brand}"}
                value={a.value}
                onInput={(e) => setAction(i, { value: e.currentTarget.value })}
              />
              {rule.actions.length > 1 ? (
                <s-button
                  variant="tertiary"
                  icon="x"
                  accessibilityLabel="Remove action"
                  onClick={() => onChange({ ...rule, actions: rule.actions.filter((_, j) => j !== i) })}
                />
              ) : (
                <span />
              )}
            </div>
          ))}
          <div className="fs-token-row">
            <s-text color="subdued">Insert a value:</s-text>
            {RULE_TOKENS.map((t) => (
              <button
                key={t}
                type="button"
                className="fs-token"
                onClick={() => {
                  const last = rule.actions.length - 1;
                  setAction(last, { value: `${rule.actions[last].value}{${t}}` });
                }}
              >
                {`{${t}}`}
              </button>
            ))}
          </div>
          {rule.actions.length < 5 && (
            <span>
              <s-button
                variant="tertiary"
                icon="plus"
                onClick={() => onChange({ ...rule, actions: [...rule.actions, { field: "custom_label_0", type: "set", value: "" }] })}
              >
                Another action
              </s-button>
            </span>
          )}
        </div>

        <RulePreviewPanel rule={rule} valid={valid} />
      </s-stack>
      <s-button
        slot="primary-action"
        variant="primary"
        disabled={!valid}
        loading={saving}
        commandFor={RULE_MODAL_ID}
        command="--hide"
        onClick={() => onSave(rule)}
      >
        Save rule
      </s-button>
      <s-button slot="secondary-actions" commandFor={RULE_MODAL_ID} command="--hide">
        Cancel
      </s-button>
    </s-modal>
  );
}

const fieldLabel = (f: string) => GOOGLE_ATTRIBUTES.find((g) => g.value === f)?.label ?? f;

/**
 * Live preview: shortly after the rule stops changing, runs it on a sample of live products and shows
 * what it matches and how values change (before → after).
 */
function RulePreviewPanel({ rule, valid }: { rule: FeedRule; valid: boolean }) {
  const fetcher = useFetcher<{ ok: boolean; message?: string; preview?: RulePreview }>();
  const key = JSON.stringify(rule);
  const { submit } = fetcher;

  useEffect(() => {
    if (!valid) return;
    const timer = setTimeout(() => submit({ intent: "rule_preview", data: key }, { method: "post" }), 600);
    return () => clearTimeout(timer);
  }, [key, valid, submit]);

  const loading = fetcher.state !== "idle";
  const result = fetcher.data;
  const p = result?.preview;

  return (
    <div className="fs-rule-block fs-rule-preview" aria-live="polite">
      <span className="fs-rule-preview__head">
        <span className="fs-rule-block__title">Preview</span>
        <s-text color="subdued">
          {loading ? "Checking your products…" : p ? `On ${p.sampleProducts} sample products from your store` : "On a sample of your products"}
        </s-text>
      </span>

      {!valid ? (
        <s-text color="subdued">Fill in every value to see what this rule changes.</s-text>
      ) : result && !result.ok ? (
        <s-text color="subdued">{result.message ?? "Couldn't preview this rule."}</s-text>
      ) : !p ? (
        <div className="fs-rule-preview__loading">
          <span className="fs-sk" style={{ inlineSize: "60%", blockSize: 14 }} />
          <span className="fs-sk" style={{ inlineSize: "90%", blockSize: 40 }} />
        </div>
      ) : (
        <div className={`fs-rule-preview__body${loading ? " is-stale" : ""}`}>
          <div className="fs-rule-preview__stats">
            <span className="fs-rule-stat fs-tone-info">
              <strong>{p.matchedProducts}</strong> of {p.sampleProducts} products match
            </span>
            <span className="fs-rule-stat fs-tone-magic">
              <strong>{p.matchedVariants}</strong> variants
            </span>
            <span className={`fs-rule-stat fs-tone-${p.changedVariants ? "success" : "neutral"}`}>
              <strong>{p.changedVariants}</strong> change
            </span>
          </div>

          {p.warnings.map((w) => (
            <span key={w} className="fs-rule-warning">
              <s-icon type="alert-triangle" tone="warning" size="small" />
              {w}
            </span>
          ))}

          {p.matchedVariants === 0 ? (
            <s-text color="subdued">No product in the sample matches. Check the conditions, or save if it&apos;s meant for products not in the sample.</s-text>
          ) : p.examples.length === 0 ? (
            <s-text color="subdued">Matching products already have these values, so nothing changes.</s-text>
          ) : (
            <div className="fs-rule-examples">
              {p.examples.map((e, i) => (
                <div key={i} className="fs-rule-example">
                  <span className="fs-rule-example__img">{e.image && <img src={thumbnailUrl(e.image, 80)} alt="" />}</span>
                  <span className="fs-rule-example__body">
                    <span className="fs-rule-example__meta">
                      {e.title} · <b>{fieldLabel(e.field)}</b>
                    </span>
                    <span className="fs-rule-example__before">{e.before || "(empty)"}</span>
                    <span className="fs-rule-example__after">{e.after || "(empty)"}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
