import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getProductDetail, saveProductEdits, setProductsExcluded } from "../lib/feed.server";
import { EDITABLE_FIELDS, type EditableField } from "../lib/feed/editable";
import { EDIT_MODAL_ID, EditForGoogle } from "../features/products/EditForGoogle";
import { formatPrice, thumbnailUrl, timeAgo } from "../lib/format";
import { HealthRing, IconTile, StatusBar, type Segment } from "../components/ui";
import { STATUS_META, itemStatus, type ItemStatus } from "../features/products";
import { ISSUE_HELP } from "../features/products/issueHelp";
import type { GoogleItem } from "../lib/feed";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const productId = params.productId ?? "";
  if (!/^\d{1,20}$/.test(productId)) throw new Response("Not found", { status: 404 });
  const detail = await getProductDetail(admin, session.shop, productId);
  if (!detail) throw new Response("Product not found", { status: 404 });
  return { ...detail, lastSynced: timeAgo(detail.lastSynced) };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  if (form.get("intent") === "edit") {
    try {
      return await saveProductEdits(session.shop, JSON.parse(String(form.get("data") ?? "null")));
    } catch {
      return { ok: false, message: "Couldn't read the changes" };
    }
  }
  const exclude = form.get("intent") === "exclude";
  await setProductsExcluded(session.shop, [params.productId ?? ""], exclude);
  return { ok: true, message: exclude ? "Product excluded from the feed" : "Product included in the feed" };
};

/** What Google gets, in reading order. `key` marks attributes Google ranks on (shown even when empty). */
const ATTRIBUTES: { field: string; label: string; key?: boolean; mono?: boolean }[] = [
  { field: "id", label: "Item ID", mono: true },
  { field: "item_group_id", label: "Group ID", mono: true },
  { field: "title", label: "Title", key: true },
  { field: "description", label: "Description", key: true },
  { field: "price", label: "Price", key: true },
  { field: "sale_price", label: "Sale price" },
  { field: "availability", label: "Availability", key: true },
  { field: "condition", label: "Condition" },
  { field: "brand", label: "Brand", key: true },
  { field: "gtin", label: "GTIN", key: true, mono: true },
  { field: "mpn", label: "MPN", mono: true },
  { field: "identifier_exists", label: "Identifier exists" },
  { field: "google_product_category", label: "Google category", key: true },
  { field: "product_type", label: "Product type" },
  { field: "color", label: "Color" },
  { field: "size", label: "Size" },
  { field: "gender", label: "Gender" },
  { field: "age_group", label: "Age group" },
  { field: "size_system", label: "Size system" },
  { field: "size_type", label: "Size type" },
  { field: "material", label: "Material" },
  { field: "pattern", label: "Pattern" },
  { field: "link", label: "Product link", key: true, mono: true },
  { field: "image_link", label: "Main image", key: true, mono: true },
  { field: "additional_image_link", label: "More images" },
  { field: "shopping_ads_excluded_country", label: "Hidden in" },
  { field: "min_handling_time", label: "Handling (min days)" },
  { field: "max_handling_time", label: "Handling (max days)" },
  { field: "custom_label_0", label: "Custom label 0" },
  { field: "custom_label_1", label: "Custom label 1" },
  { field: "custom_label_2", label: "Custom label 2" },
  { field: "custom_label_3", label: "Custom label 3" },
  { field: "custom_label_4", label: "Custom label 4" },
];

/** Fields whose issue codes point at them, so the attribute row can show the problem. */
const FIELD_ISSUES: Record<string, string[]> = {
  title: ["missing_title", "title_too_long", "title_too_short"],
  description: ["missing_description", "short_description"],
  price: ["bad_price"],
  link: ["bad_link"],
  image_link: ["missing_image"],
  brand: ["missing_brand"],
  gtin: ["missing_identifier", "identifier_conflict"],
  identifier_exists: ["bad_identifier_exists"],
  google_product_category: ["missing_category"],
  color: ["missing_color", "bad_color"],
  size: ["missing_size", "bad_size"],
  gender: ["missing_gender", "bad_gender"],
  age_group: ["missing_age_group", "bad_age_group"],
  size_system: ["bad_size_system"],
  size_type: ["bad_size_type"],
};

const AVAILABILITY: Record<string, string> = { in_stock: "In stock", out_of_stock: "Out of stock", preorder: "Preorder", backorder: "Backorder" };

function variantName(item: GoogleItem, index: number) {
  const parts = [item.color, item.size].filter(Boolean);
  return parts.length ? parts.join(" / ") : `Variant ${index + 1}`;
}

export default function ProductDetailPage() {
  const d = useLoaderData<typeof loader>();
  const shopify = useAppBridge();
  const fetcher = useFetcher<typeof action>();
  const [selected, setSelected] = useState(0);
  const sentIntent = fetcher.state !== "idle" ? String(fetcher.formData?.get("intent") ?? "") : "";
  const busy = sentIntent === "exclude" || sentIntent === "include";
  const excluded = busy ? sentIntent === "exclude" : d.excluded;

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.state, fetcher.data, shopify]);

  const variants = d.variants.map((v, i) => ({
    ...v,
    name: variantName(v.item, i),
    status: itemStatus({ excluded, issues: v.issues, score: v.score }) as ItemStatus,
  }));
  const counts = { ready: 0, attention: 0, blocked: 0, excluded: 0 } as Record<ItemStatus, number>;
  for (const v of variants) counts[v.status]++;
  const ready = variants.length ? Math.round((counts.ready / variants.length) * 100) : 0;
  const avgScore = variants.length ? Math.round(variants.reduce((s, v) => s + v.score, 0) / variants.length) : 0;
  const current = variants[Math.min(selected, variants.length - 1)];

  // Problems across variants, errors first, then by how many variants they hit.
  const problems = new Map<string, { code: string; message: string; severity: string; count: number }>();
  for (const v of variants) {
    for (const issue of v.issues) {
      const p = problems.get(issue.code) ?? { ...issue, count: 0 };
      p.count++;
      problems.set(issue.code, p);
    }
  }
  const problemList = [...problems.values()].sort(
    (a, b) => Number(b.severity === "error") - Number(a.severity === "error") || b.count - a.count,
  );

  const segments: Segment[] = (["ready", "attention", "blocked", "excluded"] as ItemStatus[]).map((s) => ({
    key: s,
    label: STATUS_META[s].label,
    value: counts[s],
    tone: STATUS_META[s].tone,
  }));

  const toggleExcluded = () => fetcher.submit({ intent: excluded ? "include" : "exclude" }, { method: "post" });

  return (
    <s-page heading={d.product.title} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/products">
        Products
      </s-link>
      <s-button slot="secondary-actions" icon="external" href={`shopify://admin/products/${d.product.id}`} target="_blank">
        Edit in Shopify
      </s-button>
      <s-button slot="secondary-actions" icon={excluded ? "view" : "hide"} loading={busy} onClick={toggleExcluded}>
        {excluded ? "Include in feed" : "Exclude from feed"}
      </s-button>

      {d.product.status !== "ACTIVE" && (
        <s-banner tone="warning" heading={`This product is ${d.product.status.toLowerCase()} in Shopify`}>
          Only active products are sent to Google. Set it to active in Shopify to list it.
        </s-banner>
      )}
      {excluded && (
        <s-banner tone="info" heading="Excluded from your feed">
          You kept this product out of the feed, so Google doesn&apos;t get it. Include it again at any time.
        </s-banner>
      )}

      <s-section accessibilityLabel="Product health">
        <div className="fs-pd-hero">
          <ProductPhotos images={d.product.images} title={d.product.title} />
          <div className="fs-hero__body">
            <span className="fs-pd-title-row">
              <span className="fs-pd-title-text">
                <span className="fs-hero__title">
                  {counts.blocked > 0
                    ? `${counts.blocked} of ${variants.length} variants are blocked`
                    : counts.attention > 0
                      ? `${counts.attention} of ${variants.length} variants can rank higher`
                      : variants.length
                        ? excluded
                          ? "Excluded from the feed"
                          : "Every variant is ready for Google"
                        : "No variants go to Google"}
                </span>
                <s-text color="subdued">
                  {[d.product.vendor, d.product.productType, `${d.product.variantCount} variants`, `score ${avgScore}/100`]
                    .filter(Boolean)
                    .join(" · ")}
                </s-text>
              </span>
            </span>
            {variants.length > 0 ? (
              <StatusBar segments={segments} label="Variants by status" />
            ) : (
              <s-text color="subdued">No variant passes your feed filters, so nothing from this product is sent.</s-text>
            )}
            {d.product.collections.length > 0 && (
              <div className="fs-pd-tags" aria-label="Collections">
                {d.product.collections.slice(0, 8).map((c) => (
                  <span key={c} className="fs-help-q__tag">
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
          {variants.length > 0 && (
            <HealthRing segments={segments.filter((s) => s.key !== "excluded")} value={`${ready}%`} caption="ready for Google" />
          )}
        </div>
      </s-section>

      {problemList.length > 0 && (
        <s-section heading="What to fix">
          <div className="fs-list">
            {problemList.map((p) => {
              const help = ISSUE_HELP[p.code];
              const error = p.severity === "error";
              return (
                <div key={p.code} className="fs-row fs-row--static fs-pd-fix">
                  <IconTile icon={error ? "alert-circle" : "alert-triangle"} tone={error ? "critical" : "warning"} />
                  <span className="fs-row__body">
                    <span className="fs-pd-fix__title">
                      <s-text type="strong">{p.message}</s-text>
                      <s-badge tone={error ? "critical" : "warning"}>{error ? "Error" : "Warning"}</s-badge>
                    </span>
                    {help && <s-text color="subdued">{help.fix}</s-text>}
                  </span>
                  <span className="fs-row__meta">
                    {p.count === variants.length ? "All variants" : `${p.count} of ${variants.length} variants`}
                  </span>
                  {help?.action && (
                    <Link to={help.action.to} className="fs-an-link">
                      {help.action.label}
                      <s-icon type="chevron-right" size="small" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </s-section>
      )}

      {current && (
        <s-section heading={variants.length > 1 ? "Variants" : "What Google gets"}>
          <div className={`fs-pd-variants${variants.length > 1 ? "" : " fs-pd-variants--single"}`}>
            {variants.length > 1 && (
              <div className="fs-pd-vlist" role="group" aria-label="Variants">
                {variants.map((v, i) => (
                  <button
                    key={v.variantId}
                    type="button"
                    aria-pressed={i === selected}
                    aria-label={`${v.name}, ${STATUS_META[v.status].label}, score ${v.score}`}
                    className={`fs-pd-vrow fs-tone-${STATUS_META[v.status].tone}`}
                    onClick={() => setSelected(i)}
                  >
                    <span className="fs-dot" />
                    <span className="fs-pd-vrow__name">{v.name}</span>
                    <span className="fs-pd-vrow__meta">{formatPrice(v.item.sale_price ?? v.item.price)}</span>
                    <span className="fs-pd-vrow__score">{v.score}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="fs-pd-detail">
              <div className="fs-pd-preview" aria-label="How the listing can look on Google">
                <span className="fs-pd-preview__img">
                  {current.item.image_link ? <img src={thumbnailUrl(current.item.image_link, 400)} alt="" /> : <s-icon type="image" />}
                </span>
                <span className="fs-pd-preview__body">
                  <span className="fs-pd-preview__label">Google listing preview</span>
                  <span className="fs-pd-preview__title">{current.item.title}</span>
                  <span className="fs-pd-preview__price">
                    {current.item.sale_price ? (
                      <>
                        <strong>{formatPrice(current.item.sale_price)}</strong> <s>{formatPrice(current.item.price)}</s>
                      </>
                    ) : (
                      <strong>{formatPrice(current.item.price)}</strong>
                    )}
                  </span>
                  <span className="fs-pd-preview__meta">
                    {safeHost(current.item.link)} · {AVAILABILITY[current.item.availability] ?? current.item.availability}
                    {current.item.brand ? ` · ${current.item.brand}` : ""}
                  </span>
                </span>
                <span className={`fs-pd-preview__status fs-tone-${STATUS_META[current.status].tone}`}>
                  <span className="fs-dot" /> {STATUS_META[current.status].label} · {current.score}/100
                </span>
              </div>

              <div className="fs-pd-edit-row">
                <s-text type="strong">What Google gets</s-text>
                {current.edited.length > 0 && (
                  <span className="fs-edit-tag">
                    {current.edited.length} edited by you
                  </span>
                )}
                <s-button icon="edit" commandFor={EDIT_MODAL_ID} command="--show">
                  Edit for Google
                </s-button>
              </div>
              <AttributeTable item={current.item} issues={current.issues.map((i) => i.code)} edited={current.edited} />
              <EditForGoogle
                variant={{
                  itemId: current.item.id,
                  name: current.name,
                  values: Object.fromEntries(EDITABLE_FIELDS.map((f) => [f, String(current.item[f] ?? "")])) as Record<EditableField, string>,
                  base: current.base,
                  edited: current.edited,
                }}
                allItemIds={variants.map((v) => v.item.id)}
                saving={fetcher.state !== "idle" && fetcher.formData?.get("intent") === "edit"}
                onSave={(change) => fetcher.submit({ intent: "edit", data: JSON.stringify(change) }, { method: "post" })}
              />
              <s-text color="subdued">
                Read live from Shopify with your filters, rules{d.imported ? ", imported values" : ""} and ID format: what the next
                sync sends. Last sync {d.lastSynced.toLowerCase()}.
              </s-text>
            </div>
          </div>
        </s-section>
      )}
    </s-page>
  );
}

/** Big main photo (whole image, never cropped) with a strip of the product's other photos. */
/**
 * Big main photo (whole image, never cropped) and a slim slider of the product's other photos: no
 * visible scrollbar, round ‹ › buttons only when there is more to see, mouse wheel scrolls sideways,
 * and the chosen photo scrolls into view. Previous / next arrows also on the big photo.
 */
function ProductPhotos({ images, title }: { images: string[]; title: string }) {
  const [shown, setShown] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const main = images[Math.min(shown, images.length - 1)];

  const measure = useCallback(() => {
    const el = strip.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    measure();
    const el = strip.current;
    if (!el) return;
    // Mouse wheel moves the strip sideways (only when it can scroll).
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", measure);
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", measure);
    };
  }, [measure, images.length]);

  useEffect(() => {
    strip.current?.children[shown]?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [shown]);

  const slide = (dir: 1 | -1) => strip.current?.scrollBy({ left: dir * 150, behavior: "smooth" });
  const go = (dir: 1 | -1) => setShown((i) => (i + dir + images.length) % images.length);

  if (!main) {
    return (
      <span className="fs-pd-photo fs-pd-photo--empty">
        <s-icon type="image" />
        <s-text color="subdued">No image</s-text>
      </span>
    );
  }
  return (
    <div className="fs-pd-photos">
      <div className="fs-pd-photo-wrap">
        <a className="fs-pd-photo" href={main} target="_blank" rel="noreferrer" title="Open full size">
          <img src={thumbnailUrl(main, 800)} alt={title} />
        </a>
        {images.length > 1 && (
          <>
            <button type="button" className="fs-pd-nav fs-pd-nav--prev" aria-label="Previous photo" onClick={() => go(-1)}>
              <s-icon type="chevron-left" size="small" />
            </button>
            <button type="button" className="fs-pd-nav fs-pd-nav--next" aria-label="Next photo" onClick={() => go(1)}>
              <s-icon type="chevron-right" size="small" />
            </button>
            <span className="fs-pd-photo__count">
              {shown + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="fs-pd-slider">
          {!edges.start && (
            <button type="button" className="fs-pd-slide fs-pd-slide--prev" aria-label="Scroll photos left" onClick={() => slide(-1)}>
              <s-icon type="chevron-left" size="small" />
            </button>
          )}
          <div ref={strip} className="fs-pd-strip" role="group" aria-label="Product photos" onScroll={measure}>
            {images.map((src, i) => (
              <button
                key={src}
                type="button"
                className="fs-pd-strip__item"
                aria-pressed={i === shown}
                aria-label={`Photo ${i + 1} of ${images.length}`}
                onClick={() => setShown(i)}
              >
                <img src={thumbnailUrl(src, 120)} alt="" />
              </button>
            ))}
          </div>
          {!edges.end && (
            <button type="button" className="fs-pd-slide fs-pd-slide--next" aria-label="Scroll photos right" onClick={() => slide(1)}>
              <s-icon type="chevron-right" size="small" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function safeHost(link: string) {
  try {
    return new URL(link).host;
  } catch {
    return link;
  }
}

function AttributeTable({ item, issues, edited }: { item: GoogleItem; issues: string[]; edited: string[] }) {
  const [showAll, setShowAll] = useState(false);
  const rows = ATTRIBUTES.map((a) => {
    const raw = item[a.field];
    const value = Array.isArray(raw)
      ? a.field === "additional_image_link"
        ? `${raw.length} ${raw.length === 1 ? "image" : "images"}`
        : raw.join(", ")
      : (raw ?? "");
    const problem = (FIELD_ISSUES[a.field] ?? []).find((code) => issues.includes(code));
    return { ...a, value, problem };
  }).filter((r) => r.value || r.key || r.problem);
  const visible = showAll ? rows : rows.filter((r) => r.key || r.problem || ["sale_price", "color", "size", "gender", "age_group"].includes(r.field));

  return (
    <div className="fs-pd-attrs">
      {visible.map((r) => (
        <div key={r.field} className={`fs-pd-attr${r.problem ? " has-problem" : ""}`}>
          <span className="fs-pd-attr__label">
            {r.label}
            {edited.includes(r.field) && <span className="fs-edit-tag">Edited</span>}
          </span>
          <span className={`fs-pd-attr__value${r.mono ? " is-mono" : ""}${r.field === "description" ? " is-clamp" : ""}`}>
            {r.field === "availability" ? AVAILABILITY[r.value] ?? r.value : r.field.includes("price") && r.value ? formatPrice(r.value) : r.value || "Missing"}
          </span>
          <span className="fs-pd-attr__state" title={r.problem ? ISSUE_HELP[r.problem]?.fix : undefined}>
            {r.problem ? <s-icon type="alert-triangle" tone="warning" size="small" /> : r.value ? <s-icon type="check" tone="success" size="small" /> : null}
          </span>
        </div>
      ))}
      {rows.length > visible.length || showAll ? (
        <button type="button" className="fs-pd-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show key attributes" : `Show all ${rows.length} attributes`}
        </button>
      ) : null}
    </div>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
