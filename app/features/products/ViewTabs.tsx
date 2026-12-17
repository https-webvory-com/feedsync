import { useState } from "react";
import { CONNECT_GOOGLE_MODAL_ID } from "../../components/ConnectGoogleModal";
import { GOOGLE_CONNECT_ENABLED } from "../../lib/flags";
import { GOOGLE_FILTERS, STATUS_META, type GoogleFilter, type ProductView } from "./productQuery";
import { arrowNav } from "../../components/a11y";

export interface SavedViewTab {
  id: string;
  name: string;
  params: string;
}

export interface ViewTabsProps {
  view: ProductView;
  counts: Record<ProductView, number>;
  savedViews: SavedViewTab[];
  /** Id of the saved view the URL came from; cleared as soon as a filter changes. */
  activeSavedViewId: string | null;
  pending: boolean;
  onSelectView: (view: ProductView) => void;
  onOpenSavedView: (view: SavedViewTab) => void;
  onSaveView: (name: string) => void;
  onDeleteView: (id: string) => void;
  /** The feed is in Merchant Center, so Google's statuses can filter the table. */
  googleConnected: boolean;
  google: GoogleFilter;
  onSelectGoogle: (google: GoogleFilter) => void;
}

const STATUS_TABS: { view: ProductView; label: string; tone: string }[] = [
  { view: "all", label: "All", tone: "info" },
  { view: "ready", label: STATUS_META.ready.label, tone: "success" },
  { view: "attention", label: STATUS_META.attention.label, tone: "warning" },
  { view: "blocked", label: STATUS_META.blocked.label, tone: "critical" },
  { view: "excluded", label: STATUS_META.excluded.label, tone: "neutral" },
];

const MORE_MENU_ID = "product-views-menu";
const SAVE_POPOVER_ID = "product-save-view-popover";

/** Status tabs with coloured counts, the merchant's saved views, a "More views" menu and "+". */
export function ViewTabs(props: ViewTabsProps) {
  const { view, counts, savedViews, activeSavedViewId, pending } = props;
  const [name, setName] = useState("");
  const activeSaved = savedViews.find((v) => v.id === activeSavedViewId) ?? null;

  const save = () => {
    if (!name.trim()) return;
    props.onSaveView(name);
    setName("");
  };

  return (
    <div className="fs-tabs" role="tablist" tabIndex={-1} onKeyDown={arrowNav} aria-label="Product views">
      {STATUS_TABS.map((tab) => {
        const selected = !activeSaved && view === tab.view;
        return (
          <button
            key={tab.view}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`fs-tab fs-tone-${tab.tone}`}
            onClick={() => props.onSelectView(tab.view)}
          >
            {tab.view !== "all" && <span className="fs-dot" />}
            {tab.label}
            <span className="fs-tab__count">{counts[tab.view].toLocaleString("en-US")}</span>
          </button>
        );
      })}

      {savedViews.map((saved) => (
        <button
          key={saved.id}
          type="button"
          role="tab"
          aria-selected={saved.id === activeSaved?.id}
          className="fs-tab fs-tone-magic"
          onClick={() => props.onOpenSavedView(saved)}
        >
          {saved.name}
        </button>
      ))}

      <span className="fs-tabs__actions">
        <s-button variant="tertiary" icon="caret-down" commandFor={MORE_MENU_ID}>
          More views
        </s-button>
        <s-button
          variant="tertiary"
          icon="plus"
          accessibilityLabel="Save current filters as a view"
          commandFor={SAVE_POPOVER_ID}
          loading={pending}
        />
      </span>

      <s-menu id={MORE_MENU_ID} accessibilityLabel="More views">
        {GOOGLE_CONNECT_ENABLED && (
          <s-section heading="Google status">
            {GOOGLE_FILTERS.map((g) =>
              props.googleConnected ? (
                <s-button
                  key={g.value}
                  icon={props.google === g.value ? "check" : undefined}
                  onClick={() => props.onSelectGoogle(props.google === g.value ? "" : g.value)}
                >
                  {g.label}
                </s-button>
              ) : (
                <s-button key={g.value} commandFor={CONNECT_GOOGLE_MODAL_ID} command="--show">
                  {g.label}
                </s-button>
              ),
            )}
          </s-section>
        )}
        <s-section>
          <s-button
            icon="delete"
            tone="critical"
            disabled={!activeSaved}
            onClick={() => activeSaved && props.onDeleteView(activeSaved.id)}
          >
            {activeSaved ? `Delete "${activeSaved.name}"` : "Delete view"}
          </s-button>
        </s-section>
      </s-menu>

      <s-popover id={SAVE_POPOVER_ID} inlineSize="280px">
        <s-box padding="base">
          <s-stack direction="block" gap="base">
            <s-text-field
              label="View name"
              placeholder="e.g. Out of stock dresses"
              maxLength={40}
              value={name}
              onInput={(e) => setName(e.currentTarget.value)}
            />
            <s-text color="subdued">Saves the current status, search, filters and sort.</s-text>
            <s-button
              variant="primary"
              disabled={!name.trim()}
              commandFor={SAVE_POPOVER_ID}
              command="--hide"
              onClick={save}
            >
              Save view
            </s-button>
          </s-stack>
        </s-box>
      </s-popover>
    </div>
  );
}
