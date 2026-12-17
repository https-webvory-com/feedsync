import { useRef, useState, type ReactNode } from "react";
import { EmptyState, ScoreBadge } from "../../components";
import { Dropdown } from "../../components/Dropdown";
import { SkTableRows, useDelayedFlag } from "../../components/skeletons";
import type { CachedFeedItem } from "../../lib/feed/types";
import { BULK_EDIT_MODAL_ID, BulkEditModal, type BulkEditChange } from "./BulkEditModal";
import { formatPrice, thumbnailUrl } from "../../lib/format";
import {
  GOOGLE_FILTERS,
  PAGE_SIZES,
  SORT_OPTIONS,
  STATUS_META,
  itemStatus,
  type ProductQuery,
  type SortKey,
  type StockFilter,
} from "./productQuery";

export interface ProductIndexTableProps {
  rows: CachedFeedItem[];
  query: ProductQuery;
  page: number;
  totalPages: number;
  filteredCount: number;
  rangeStart: number;
  rangeEnd: number;
  loading: boolean;
  bulkPending: boolean;
  onQueryChange: (patch: Partial<ProductQuery>) => void;
  onClearFilters: () => void;
  onSetExcluded: (productIds: string[], excluded: boolean) => void;
  /** Edit for Google on the selection: these variants, or every variant matching the filters. */
  onBulkEdit: (target: { itemIds: string[] } | { allMatching: true }, change: BulkEditChange) => void;
  bulkEditPending: boolean;
  /** View tabs shown at the top of the card. */
  tabs?: ReactNode;
  /** Issues present in the feed, for the issue filter. */
  issueOptions: { code: string; message: string; count: number }[];
}

const STOCK_LABELS: Record<StockFilter, string> = {
  any: "Any stock",
  in_stock: "In stock",
  out_of_stock: "Out of stock",
};

const SEARCH_DEBOUNCE_MS = 300;

export function ProductIndexTable(props: ProductIndexTableProps) {
  const {
    rows,
    query,
    loading,
    bulkPending,
    onQueryChange,
    onSetExcluded,
    onBulkEdit,
    bulkEditPending,
    issueOptions,
  } = props;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // "Select all N that match": the edit goes to every page, not just this one.
  const [allMatching, setAllMatching] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Selection only counts rows on the current page, so a new page or query starts clean.
  // Filter, sort or page change: skeleton rows instead of stale ones (after a short delay).
  const showSkeleton = useDelayedFlag(loading, "table");
  const pageIds = rows.map((r) => r.id);
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const allSelected =
    selectedRows.length > 0 && selectedRows.length === rows.length;
  const someSelected = selectedRows.length > 0 && !allSelected;
  const selectedProductIds = [...new Set(selectedRows.map((r) => r.productId))];
  const productWord = selectedProductIds.length === 1 ? "product" : "products";

  const clearSelection = () => {
    setSelected(new Set());
    setAllMatching(false);
  };

  const change = (patch: Partial<ProductQuery>) => {
    clearSelection();
    onQueryChange({ page: 1, ...patch });
  };

  const onSearchInput = (value: string) => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(
      () => change({ q: value.trim() }),
      SEARCH_DEBOUNCE_MS,
    );
  };

  const toggleRow = (id: string, checked: boolean) => {
    setAllMatching(false);
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePage = (checked: boolean) => {
    setAllMatching(false);
    setSelected(checked ? new Set(pageIds) : new Set());
  };

  const bulk = (excluded: boolean) => {
    onSetExcluded(selectedProductIds, excluded);
    clearSelection();
  };

  const canSelectAllMatching = allSelected && props.filteredCount > rows.length;
  const editCount = allMatching ? props.filteredCount : selectedRows.length;
  const bulkEdit = (change: BulkEditChange) => {
    onBulkEdit(allMatching ? { allMatching: true } : { itemIds: selectedRows.map((r) => r.id) }, change);
    clearSelection();
  };

  const chipsActive =
    query.q !== "" || query.stock !== "any" || query.issue !== "" || query.google !== "";
  const googleLabel = GOOGLE_FILTERS.find((g) => g.value === query.google)?.label;
  const filtersActive = chipsActive || query.view !== "all";
  const issueLabel =
    issueOptions.find((o) => o.code === query.issue)?.message ??
    query.issue.replace(/_/g, " ");

  return (
    <>
      {/* Tabs, search and filters stay pinned while the rows scroll. Kept outside s-section:
        Polaris cards clip their content, which would stop position: sticky. */}
      <div className="fs-sticky">
        {props.tabs && <div className="fs-tabs-wrap">{props.tabs}</div>}
        <div className="fs-sticky__filters">
          {selectedRows.length > 0 ? (
            <s-box padding="small" background="subdued" borderRadius="base">
              <s-stack
                direction="inline"
                gap="small"
                alignItems="center"
                justifyContent="space-between"
              >
                <s-stack direction="inline" gap="small" alignItems="center">
                  <s-text type="strong">
                    {allMatching
                      ? `All ${props.filteredCount.toLocaleString("en-US")} matching variants selected`
                      : `${selectedRows.length} selected (${selectedProductIds.length} ${productWord})`}
                  </s-text>
                  {canSelectAllMatching && (
                    <s-button variant="tertiary" onClick={() => setAllMatching((v) => !v)}>
                      {allMatching
                        ? "Only this page"
                        : `Select all ${props.filteredCount.toLocaleString("en-US")} that match`}
                    </s-button>
                  )}
                </s-stack>
                <s-stack direction="inline" gap="small">
                  <s-button
                    variant="primary"
                    icon="edit"
                    loading={bulkEditPending}
                    commandFor={BULK_EDIT_MODAL_ID}
                    command="--show"
                  >
                    Edit for Google
                  </s-button>
                  {!allMatching && (
                    <>
                      <s-button loading={bulkPending} onClick={() => bulk(true)}>
                        Exclude from feed
                      </s-button>
                      <s-button loading={bulkPending} onClick={() => bulk(false)}>
                        Include in feed
                      </s-button>
                    </>
                  )}
                  <s-button
                    variant="tertiary"
                    onClick={clearSelection}
                  >
                    Cancel
                  </s-button>
                </s-stack>
              </s-stack>
            </s-box>
          ) : (
            <s-stack direction="block" gap="small">
              <div className="fs-filter-row">
                <div className="fs-filter-row__search">
                  <s-search-field
                    key={query.q === "" ? "empty" : "search"}
                    label="Search products"
                    labelAccessibilityVisibility="exclusive"
                    placeholder="Search by name, SKU, GTIN or variant ID"
                    defaultValue={query.q}
                    onInput={(e) => onSearchInput(e.currentTarget.value)}
                  />
                </div>
                <Dropdown
                  label="Stock"
                  labelHidden
                  icon="inventory"
                  width="220px"
                  value={query.stock}
                  options={(Object.keys(STOCK_LABELS) as StockFilter[]).map((key) => ({
                    value: key,
                    label: STOCK_LABELS[key],
                  }))}
                  onChange={(v) => change({ stock: v as StockFilter })}
                />
                <Dropdown
                  label="Issue"
                  labelHidden
                  icon="alert-triangle"
                  width="340px"
                  searchable
                  value={query.issue}
                  options={[
                    { value: "", label: "Any issue" },
                    ...issueOptions.map((o) => ({
                      value: o.code,
                      label: o.message,
                      hint: `${o.count.toLocaleString("en-US")} variants`,
                    })),
                  ]}
                  onChange={(v) => change({ issue: v })}
                />
                <Dropdown
                  label="Sort by"
                  labelHidden
                  icon="sort"
                  width="240px"
                  value={query.sort}
                  options={SORT_OPTIONS}
                  onChange={(v) => change({ sort: v as SortKey })}
                />
              </div>

              {chipsActive && (
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  {query.q !== "" && (
                    <s-clickable-chip
                      removable
                      onRemove={() => change({ q: "" })}
                      accessibilityLabel="Clear search"
                    >
                      Search: {query.q}
                    </s-clickable-chip>
                  )}
                  {query.issue !== "" && (
                    <s-clickable-chip
                      removable
                      onRemove={() => change({ issue: "" })}
                      accessibilityLabel="Remove issue filter"
                    >
                      Issue: {issueLabel}
                    </s-clickable-chip>
                  )}
                  {googleLabel && (
                    <s-clickable-chip
                      removable
                      onRemove={() => change({ google: "" })}
                      accessibilityLabel="Remove Google status filter"
                    >
                      Google: {googleLabel}
                    </s-clickable-chip>
                  )}
                  {query.stock !== "any" && (
                    <s-clickable-chip
                      removable
                      onRemove={() => change({ stock: "any" })}
                      accessibilityLabel="Remove stock filter"
                    >
                      {STOCK_LABELS[query.stock]}
                    </s-clickable-chip>
                  )}
                  <s-button variant="tertiary" onClick={props.onClearFilters}>
                    Clear all
                  </s-button>
                </s-stack>
              )}

            </s-stack>
          )}
        </div>
      </div>

      <s-section padding="none" accessibilityLabel="Feed products">
        <s-table
          paginate
          hasPreviousPage={props.page > 1}
          hasNextPage={props.page < props.totalPages}
          onPreviousPage={() => onQueryChange({ page: props.page - 1 })}
          onNextPage={() => onQueryChange({ page: props.page + 1 })}
        >
          <s-table-header-row>
            <s-table-header>
              <s-checkbox
                accessibilityLabel="Select all on this page"
                checked={allSelected}
                indeterminate={someSelected}
                disabled={rows.length === 0}
                onChange={(e) => togglePage(e.currentTarget.checked)}
              />
            </s-table-header>
            <s-table-header listSlot="primary">Product</s-table-header>
            <s-table-header format="currency">Price</s-table-header>
            <s-table-header>Stock</s-table-header>
            <s-table-header format="numeric">Score</s-table-header>
            <s-table-header listSlot="secondary">Status</s-table-header>
            <s-table-header>What to fix</s-table-header>
          </s-table-header-row>

          <s-table-body>
            {showSkeleton ? <SkTableRows rows={Math.min(Math.max(rows.length, 5), 10)} /> : rows.map((item) => {
              const status = itemStatus(item);
              const meta = STATUS_META[status];
              const topIssue =
                item.issues.find((i) => i.severity === "error") ??
                item.issues[0];
              return (
                <s-table-row key={item.id}>
                  <s-table-cell>
                    <s-checkbox
                      accessibilityLabel={`Select ${item.title}`}
                      checked={selected.has(item.id)}
                      onChange={(e) =>
                        toggleRow(item.id, e.currentTarget.checked)
                      }
                    />
                  </s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small" alignItems="center">
                      <s-thumbnail
                        src={thumbnailUrl(item.image)}
                        alt={item.title}
                        size="small"
                      />
                      <s-stack direction="block" gap="small-300">
                        <s-link href={`/app/products/${item.productId}`}>
                          {item.title}
                        </s-link>
                        <s-text color="subdued">
                          {[item.brand, `Variant ${item.id}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </s-text>
                      </s-stack>
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    {item.salePrice ? (
                      <s-stack direction="block" gap="small-300">
                        <s-text>{formatPrice(item.salePrice)}</s-text>
                        <s-text color="subdued">
                          was {formatPrice(item.price)}
                        </s-text>
                      </s-stack>
                    ) : (
                      formatPrice(item.price)
                    )}
                  </s-table-cell>
                  <s-table-cell>
                    <s-badge
                      tone={
                        item.availability === "in_stock" ? "success" : "neutral"
                      }
                    >
                      {item.availability === "in_stock"
                        ? "In stock"
                        : "Out of stock"}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <ScoreBadge score={item.score} />
                  </s-table-cell>
                  <s-table-cell>
                    <s-stack direction="block" gap="small-300">
                      <s-badge tone={meta.tone}>{meta.label}</s-badge>
                      {item.googleStatus && <GoogleBadge status={item.googleStatus} />}
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    {topIssue ? (
                      <s-stack direction="block" gap="small-300">
                        <s-text>{topIssue.message}</s-text>
                        {item.issues.length > 1 && (
                          <s-text color="subdued">
                            +{item.issues.length - 1} more
                          </s-text>
                        )}
                      </s-stack>
                    ) : (
                      <s-text color="subdued">Nothing to fix</s-text>
                    )}
                  </s-table-cell>
                </s-table-row>
              );
            })}
          </s-table-body>
        </s-table>

        {rows.length === 0 && !showSkeleton && (
          <s-box padding="base">
            <EmptyState
              heading={
                filtersActive
                  ? "No products match"
                  : "No products in your feed yet"
              }
              description={
                filtersActive
                  ? "Try a different search, or clear the filters to see every product."
                  : "Refresh the feed to pull your active products from Shopify."
              }
            />
            {filtersActive && (
              <s-stack direction="inline" justifyContent="center">
                <s-button onClick={props.onClearFilters}>
                  Clear filters
                </s-button>
              </s-stack>
            )}
          </s-box>
        )}

        {rows.length > 0 && (
          <s-box padding="small">
            <s-grid
              gridTemplateColumns="auto 1fr"
              gap="base"
              alignItems="center"
            >
              <s-stack direction="inline" gap="small" alignItems="center">
                <s-text color="subdued">Rows per page</s-text>
                <Dropdown
                  label="Rows per page"
                  labelHidden
                  width="120px"
                  value={String(query.pageSize)}
                  options={PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }))}
                  onChange={(v) => change({ pageSize: Number(v) })}
                />
              </s-stack>
              <s-text color="subdued">
                Showing {props.rangeStart.toLocaleString("en-US")}–
                {props.rangeEnd.toLocaleString("en-US")} of{" "}
                {props.filteredCount.toLocaleString("en-US")}
              </s-text>
            </s-grid>
          </s-box>
        )}
      </s-section>
      <BulkEditModal
        variantCount={editCount}
        productCount={allMatching ? null : selectedProductIds.length}
        saving={bulkEditPending}
        onSave={bulkEdit}
      />
    </>
  );
}

/** Google's own verdict, under our status. */
function GoogleBadge({ status }: { status: string }) {
  const g = GOOGLE_FILTERS.find((f) => f.value === status);
  if (!g) return null;
  return (
    <s-badge tone={g.tone}>
      {g.value === "missing" ? "Not in Google" : `Google: ${g.label}`}
    </s-badge>
  );
}
