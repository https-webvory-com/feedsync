import { googleCategoryFor } from "./google-categories.server";
import { metafieldText, type MetafieldMapping, type MetafieldSource, type ShopifyProduct } from "./feed";

export type { MetafieldSource } from "./feed";

export type AdminClient = {
  graphql: (query: string, opts?: { variables?: Record<string, unknown> }) => Promise<Response>;
};

const VARIANTS_PER_PRODUCT = 100;
/** Google takes image_link plus up to 10 additional_image_link, so more images are never used. */
const MAX_IMAGES = 11;
/** At or below this many active products a paged fetch is quicker than a Bulk Operation. */
const PAGED_MAX_PRODUCTS = 250;

/** GraphQL for one mapped metafield, aliased `mf<i>`. Namespace and key are validated (A-Z, 0-9, _ -). */
function metafieldSelection(m: MetafieldMapping, i: number) {
  const ref = m.metaobjectField
    ? ` reference { ... on Metaobject { field(key: "${m.metaobjectField}") { value } } }`
    : "";
  return `mf${i}: metafield(namespace: "${m.namespace}", key: "${m.key}") { value${ref} }`;
}

function ownerSelections(mappings: MetafieldMapping[], owner: MetafieldMapping["owner"]) {
  return mappings.map((m, i) => (m.owner === owner ? metafieldSelection(m, i) : "")).join("\n");
}

const PRODUCT_FIELDS = `id
        title
        handle
        vendor
        productType
        tags
        status
        descriptionHtml
        createdAt
        seo { title description }
        category { id }`;

/** Variant fields every query reads. Barcode and image come separately (see below). */
const VARIANT_FIELDS = `id
            sku
            price
            compareAtPrice
            availableForSale
            selectedOptions { name value }`;

/**
 * Barcode and image through `barcodes` and `media` (ProductVariant.barcode / .image are deprecated
 * in 2026-10). Paged and single-product queries add them here; a Bulk Operation can't nest these
 * connections under variants, so it reads them in a second bulk query (VARIANT_EXTRAS_BULK).
 */
const VARIANT_EXTRAS = `barcodes(first: 1) { nodes { value } }
            media(first: 1) { nodes { ... on MediaImage { image { url } } } }`;

const VARIANT_EXTRAS_BULK = `{
  productVariants {
    edges {
      node {
        id
        barcodes { edges { node { value } } }
        media { edges { node { ... on MediaImage { id image { url } } } } }
      }
    }
  }
}`;

/** Product query with the merchant's mapped metafields added to products and variants. */
export function productsQuery(mappings: MetafieldMapping[]) {
  const product = ownerSelections(mappings, "product");
  const variant = ownerSelections(mappings, "variant");
  // Every metafield adds query cost per product (and per variant), so fetch fewer products per page.
  const pageSize = mappings.some((m) => m.owner === "variant") ? 10 : mappings.length ? 25 : 50;
  return `#graphql
  query FeedProducts($cursor: String) {
    products(first: ${pageSize}, after: $cursor, query: "status:active") {
      pageInfo { hasNextPage endCursor }
      nodes {
        ${PRODUCT_FIELDS}
        media(first: ${MAX_IMAGES}) { nodes { ... on MediaImage { image { url } } } }
        collections(first: 10) { nodes { handle } }
        ${product}
        variants(first: 100) {
          pageInfo { hasNextPage }
          nodes {
            ${VARIANT_FIELDS}
            ${VARIANT_EXTRAS}
            ${variant}
          }
        }
      }
    }
  }`;
}

/**
 * The same data as a Bulk Operation query: no page sizes, every connection returned in full.
 * Bulk limits: at most 5 connections, 2 levels deep (products > variants/media/collections).
 * `id` is selected on every child so JSONL lines can be told apart by their GID type.
 */
function bulkProductsQuery(mappings: MetafieldMapping[]) {
  return `{
  products(query: "status:active") {
    edges {
      node {
        ${PRODUCT_FIELDS}
        ${ownerSelections(mappings, "product")}
        media { edges { node { id ... on MediaImage { image { url } } } } }
        collections { edges { node { id handle } } }
        variants {
          edges {
            node {
            ${VARIANT_FIELDS}
            ${ownerSelections(mappings, "variant")}
            }
          }
        }
      }
    }
  }
}`;
}

type MetafieldValue = { value: string | null; reference?: { field?: { value: string | null } | null } | null } | null;

/** Reads the aliased metafields of one product or variant into { attribute: text }. */
function mappedValues(
  node: Record<string, unknown>,
  mappings: MetafieldMapping[],
  owner: MetafieldMapping["owner"],
): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  mappings.forEach((m, i) => {
    if (m.owner !== owner) return;
    const mf = node[`mf${i}`] as MetafieldValue | undefined;
    if (!mf) return;
    const text = metafieldText(m.metaobjectField ? mf.reference?.field?.value : mf.value);
    if (text) out[m.attribute] = text;
  });
  return Object.keys(out).length ? out : undefined;
}

const SHOP_QUERY = `#graphql
  query FeedShop { shop { currencyCode primaryDomain { host } } }`;

interface GraphqlVariant {
  id: string;
  sku: string | null;
  price: string;
  compareAtPrice: string | null;
  availableForSale: boolean;
  selectedOptions: { name: string; value: string }[];
  /** Paged / single queries only; bulk fills barcode and image from VARIANT_EXTRAS_BULK. */
  barcodes?: { nodes: { value: string | null }[] };
  media?: { nodes: { image?: { url: string } | null }[] };
}

interface GraphqlProduct {
  id: string;
  title: string;
  handle: string;
  vendor: string;
  productType: string;
  tags: string[];
  status: ShopifyProduct["status"];
  descriptionHtml: string;
  createdAt: string;
  seo: { title: string | null; description: string | null };
  category: { id: string } | null;
  media: { nodes: { image?: { url: string } }[] };
  collections: { nodes: { handle: string }[] };
  variants: { pageInfo: { hasNextPage: boolean }; nodes: GraphqlVariant[] };
}

interface GraphqlResponse<T> {
  data?: T;
  errors?: unknown;
}

export async function runQuery<T>(admin: AdminClient, query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await admin.graphql(query, variables ? { variables } : undefined);
  const json = (await res.json()) as GraphqlResponse<T>;
  if (json.errors || !json.data) {
    throw new Error(`Shopify GraphQL error: ${JSON.stringify(json.errors ?? "no data")}`);
  }
  return json.data;
}

/** Access scopes the store has granted this app (required + optional). */
export async function fetchGrantedScopes(admin: AdminClient): Promise<string[]> {
  const data = await runQuery<{ currentAppInstallation: { accessScopes: { handle: string }[] } }>(
    admin,
    `#graphql
    query GrantedScopes { currentAppInstallation { accessScopes { handle } } }`,
  );
  return data.currentAppInstallation.accessScopes.map((s) => s.handle);
}

export async function fetchShopInfo(admin: AdminClient) {
  const data = await runQuery<{ shop: { currencyCode: string; primaryDomain: { host: string } } }>(
    admin,
    SHOP_QUERY,
  );
  return { currency: data.shop.currencyCode, domain: data.shop.primaryDomain.host };
}

const SHOP_SUMMARY_QUERY = `#graphql
  query ShopSummary { shop { name description } }`;

/** The store's own description (Online Store preferences), a starting point for the AI shop summary. */
export async function fetchShopDescription(admin: AdminClient) {
  const data = await runQuery<{ shop: { name: string; description: string | null } }>(admin, SHOP_SUMMARY_QUERY);
  return { name: data.shop.name, description: data.shop.description?.trim() ?? "" };
}

export interface FetchProductsResult {
  products: ShopifyProduct[];
  /** True when the catalog hit `max` products or a product had more than 100 variants. */
  truncated: boolean;
}

/**
 * Every active product for the feed. Small catalogs use a quick paged fetch; larger ones a
 * Bulk Operation, which has no size cap and costs no rate limit. If the bulk run can't be
 * used (another app's run, a Shopify error), the paged fetch is the fallback.
 */
/** Progress of a product fetch: `read` = Shopify preparing products, `download` = our side reading them. */
export type FetchProgress = (done: number, total: number, phase: "read" | "download") => void;

export async function fetchProducts(
  admin: AdminClient,
  {
    mappings = [],
    onProgress,
    signal,
  }: { mappings?: MetafieldMapping[]; onProgress?: FetchProgress; signal?: AbortSignal } = {},
): Promise<FetchProductsResult> {
  const count = await countActiveProducts(admin).catch(() => 0);
  const paged = () => fetchProductsPaged(admin, { mappings, total: count, onProgress, signal });
  if (count && count <= PAGED_MAX_PRODUCTS) return paged();
  try {
    return await fetchProductsBulk(admin, mappings, count, onProgress, signal);
  } catch (err) {
    if (signal?.aborted) throw err; // stopped by the merchant: no fallback
    console.warn(`[feed] bulk fetch failed, using paged fetch: ${err instanceof Error ? err.message : err}`);
    return paged();
  }
}

async function countActiveProducts(admin: AdminClient): Promise<number> {
  const data = await runQuery<{ productsCount: { count: number } }>(
    admin,
    `#graphql
    query FeedProductCount { productsCount(query: "status:active", limit: null) { count } }`,
  );
  return data.productsCount.count;
}

// ---------------------------------------------------------------------------
// Bulk Operation fetch (large catalogs)
// ---------------------------------------------------------------------------

const BULK_RUN = `#graphql
  mutation FeedBulkRun($query: String!) {
    bulkOperationRunQuery(query: $query) {
      bulkOperation { id status }
      userErrors { field message code }
    }
  }`;

const BULK_CANCEL = `#graphql
  mutation FeedBulkCancel($id: ID!) {
    bulkOperationCancel(id: $id) { bulkOperation { id } userErrors { message } }
  }`;

const BULK_STATUS = `#graphql
  query FeedBulkStatus($id: ID!) {
    bulkOperation(id: $id) { id status errorCode rootObjectCount url }
  }`;

type BulkStatus = { status: string; errorCode: string | null; rootObjectCount: string; url: string | null };

/** Stay under the 15 minute sync timeout in feed.server.ts. */
const BULK_MAX_WAIT_MS = 12 * 60 * 1000;

/** Sleeps, but wakes at once when the sync is stopped. */
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });

/** Starts a Bulk Operation and waits for it; returns the JSONL URL (null when nothing matched). */
export async function runBulk(
  admin: AdminClient,
  query: string,
  signal?: AbortSignal,
  onCount?: (count: number) => void,
): Promise<string | null> {
  const run = await runQuery<{
    bulkOperationRunQuery: { bulkOperation: { id: string } | null; userErrors: { message: string }[] };
  }>(admin, BULK_RUN, { query });
  const op = run.bulkOperationRunQuery.bulkOperation;
  if (!op) throw new Error(run.bulkOperationRunQuery.userErrors.map((e) => e.message).join("; ") || "bulk run refused");

  // Poll quickly at first (small runs finish in seconds), then every 5 seconds.
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    await wait(Math.min(attempt * 1000, 5000), signal);
    if (signal?.aborted) {
      // Stop Shopify's export too, so it doesn't keep working for nothing.
      await runQuery(admin, BULK_CANCEL, { id: op.id }).catch(() => undefined);
      signal.throwIfAborted();
    }
    const status = (await runQuery<{ bulkOperation: BulkStatus }>(admin, BULK_STATUS, { id: op.id })).bulkOperation;
    if (status.status === "COMPLETED") return status.url;
    onCount?.(Number(status.rootObjectCount) || 0);
    if (status.status !== "CREATED" && status.status !== "RUNNING") {
      throw new Error(`bulk run ${status.status.toLowerCase()}${status.errorCode ? ` (${status.errorCode})` : ""}`);
    }
    if (Date.now() - started > BULK_MAX_WAIT_MS) throw new Error("bulk run took too long");
  }
}

export async function download(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`bulk download failed (${res.status})`);
  return readLines(res.body);
}

/**
 * Products and their variants' barcode + image, as two Bulk Operations run side by side (Shopify
 * allows several at once). The second exists because those fields are connections now, and bulk
 * queries can't nest connections under variants.
 */
async function fetchProductsBulk(
  admin: AdminClient,
  mappings: MetafieldMapping[],
  total: number,
  onProgress?: FetchProgress,
  signal?: AbortSignal,
): Promise<FetchProductsResult> {
  const [productsUrl, extrasUrl] = await Promise.all([
    runBulk(admin, bulkProductsQuery(mappings), signal, (n) => onProgress?.(n, total, "read")),
    runBulk(admin, VARIANT_EXTRAS_BULK, signal),
  ]);
  // No url means the query matched nothing.
  if (!productsUrl) return { products: [], truncated: false };
  const extras = extrasUrl ? await variantExtrasFromJsonl(await download(extrasUrl, signal)) : new Map<string, VariantExtras>();
  const products = await productsFromJsonl(await download(productsUrl, signal), mappings, (done) =>
    onProgress?.(done, total, "download"),
  );
  for (const p of products) {
    for (const v of p.variants) {
      const x = extras.get(v.id);
      v.barcode = x?.barcode ?? null;
      v.image = x?.image ?? null;
    }
  }
  return { products, truncated: false };
}

export interface VariantExtras {
  barcode?: string;
  image?: string;
}

/**
 * Barcode and first image per variant from the VARIANT_EXTRAS_BULK JSONL: variant lines, then child
 * lines with `__parentId` (a barcode has `value`, a media image has `image`). First one of each wins.
 */
export async function variantExtrasFromJsonl(lines: AsyncIterable<string> | Iterable<string>) {
  const out = new Map<string, VariantExtras>();
  for await (const line of lines) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as BulkLine;
    if (!row.__parentId) continue;
    const x = out.get(row.__parentId) ?? {};
    if (typeof row.value === "string" && row.value && !x.barcode) x.barcode = row.value;
    const url = (row.image as { url?: string } | null | undefined)?.url;
    if (url && !x.image) x.image = url;
    if (x.barcode || x.image) out.set(row.__parentId, x);
  }
  return out;
}

/** Splits a streamed body into lines without holding the whole (often 100 MB+) file as one string. */
export async function* readLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
    let nl = rest.indexOf("\n");
    let from = 0;
    while (nl !== -1) {
      yield rest.slice(from, nl);
      from = nl + 1;
      nl = rest.indexOf("\n", from);
    }
    rest = rest.slice(from);
    if (done) break;
  }
  if (rest) yield rest;
}

type BulkLine = Record<string, unknown> & { id?: string; __parentId?: string };

/**
 * Rebuilds products from Bulk Operation JSONL. Products come first; their media, collection
 * and variant lines follow with `__parentId`, told apart by the GID type in `id`.
 */
export async function productsFromJsonl(
  lines: AsyncIterable<string> | Iterable<string>,
  mappings: MetafieldMapping[],
  onProduct?: (count: number) => void,
): Promise<ShopifyProduct[]> {
  const byId = new Map<string, ShopifyProduct & { images: string[]; collections: string[] }>();
  for await (const line of lines) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as BulkLine;
    const parent = row.__parentId ? byId.get(row.__parentId) : undefined;
    if (!row.__parentId) {
      const p = row as unknown as GraphqlProduct;
      byId.set(p.id, { ...baseProduct(p, mappings), images: [], collections: [], variants: [] });
      if (onProduct && byId.size % 250 === 0) onProduct(byId.size);
    } else if (!parent) {
      continue;
    } else if (row.id?.startsWith("gid://shopify/ProductVariant/")) {
      parent.variants.push(toVariant(row as unknown as GraphqlVariant, mappings));
    } else if (row.id?.startsWith("gid://shopify/Collection/")) {
      parent.collections.push(String(row.handle));
    } else {
      const url = (row.image as { url?: string } | null | undefined)?.url;
      if (url && parent.images.length < MAX_IMAGES) parent.images.push(url);
    }
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------------------
// Paged fetch (small catalogs, and fallback)
// ---------------------------------------------------------------------------

function baseProduct(p: GraphqlProduct, mappings: MetafieldMapping[]) {
  return {
    id: p.id,
    title: p.title,
    handle: p.handle,
    vendor: p.vendor,
    productType: p.productType,
    tags: p.tags,
    status: p.status,
    descriptionHtml: p.descriptionHtml,
    seoTitle: p.seo.title,
    seoDescription: p.seo.description,
    createdAt: p.createdAt,
    metafields: mappedValues(p as unknown as Record<string, unknown>, mappings, "product"),
    googleCategory: googleCategoryFor(p.category?.id),
  };
}

function toVariant(v: GraphqlVariant, mappings: MetafieldMapping[]): ShopifyProduct["variants"][number] {
  return {
    id: v.id,
    sku: v.sku,
    barcode: v.barcodes?.nodes.find((b) => b.value)?.value ?? null,
    price: v.price,
    compareAtPrice: v.compareAtPrice,
    availableForSale: v.availableForSale,
    selectedOptions: v.selectedOptions,
    image: v.media?.nodes.find((m) => m.image?.url)?.image?.url ?? null,
    metafields: mappedValues(v as unknown as Record<string, unknown>, mappings, "variant"),
  };
}

/** Cursor-paginated fetch, capped at `max` products and 100 variants per product. */
async function fetchProductsPaged(
  admin: AdminClient,
  {
    max = 2000,
    mappings = [],
    total = 0,
    onProgress,
    signal,
  }: {
    max?: number;
    mappings?: MetafieldMapping[];
    total?: number;
    onProgress?: FetchProgress;
    signal?: AbortSignal;
  } = {},
): Promise<FetchProductsResult> {
  const query = productsQuery(mappings);
  const out: ShopifyProduct[] = [];
  let cursor: string | null = null;
  let truncated = false;

  let hasNextPage = true;

  while (hasNextPage) {
    signal?.throwIfAborted();
    const data: { products: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: GraphqlProduct[] } } =
      await runQuery(admin, query, { cursor });
    const page = data.products;

    for (const p of page.nodes) {
      if (out.length >= max) {
        truncated = true;
        break;
      }
      if (p.variants.pageInfo.hasNextPage) truncated = true;
      out.push({
        ...baseProduct(p, mappings),
        images: p.media.nodes.map((m) => m.image?.url).filter((u): u is string => !!u),
        collections: p.collections.nodes.map((c) => c.handle),
        variants: p.variants.nodes.slice(0, VARIANTS_PER_PRODUCT).map((v) => toVariant(v, mappings)),
      });
    }

    hasNextPage = page.pageInfo.hasNextPage;
    onProgress?.(out.length, Math.min(total || max, max), "read");
    if (out.length >= max) {
      if (hasNextPage) truncated = true;
      break;
    }
    cursor = page.pageInfo.endCursor;
  }
  return { products: out, truncated };
}

// ---------------------------------------------------------------------------
// Metafield sources (Settings > Product customization > Metafields)
// ---------------------------------------------------------------------------

const DEFINITIONS_QUERY = `#graphql
  query MetafieldSources {
    product: metafieldDefinitions(first: 100, ownerType: PRODUCT) {
      nodes { name namespace key type { name } validations { name value } }
    }
    variant: metafieldDefinitions(first: 100, ownerType: PRODUCTVARIANT) {
      nodes { name namespace key type { name } validations { name value } }
    }
  }`;

const METAOBJECT_DEFINITIONS_QUERY = `#graphql
  query MetaobjectSources {
    metaobjectDefinitions(first: 50) { nodes { id name fieldDefinitions { key name } } }
  }`;

type DefinitionNode = {
  name: string;
  namespace: string;
  key: string;
  type: { name: string };
  validations: { name: string; value: string | null }[];
};


/**
 * Metafield definitions merchants can map. Metaobject fields are included only when the optional
 * metaobject scope was granted (`withMetaobjects`).
 */
export async function fetchMetafieldSources(admin: AdminClient, withMetaobjects: boolean): Promise<MetafieldSource[]> {
  const [defs, objects] = await Promise.all([
    runQuery<{ product: { nodes: DefinitionNode[] }; variant: { nodes: DefinitionNode[] } }>(admin, DEFINITIONS_QUERY),
    withMetaobjects
      ? runQuery<{ metaobjectDefinitions: { nodes: { id: string; name: string; fieldDefinitions: { key: string; name: string }[] }[] } }>(
          admin,
          METAOBJECT_DEFINITIONS_QUERY,
        ).catch(() => null)
      : Promise.resolve(null),
  ]);
  const byId = new Map((objects?.metaobjectDefinitions.nodes ?? []).map((d) => [d.id, d]));
  const toSource = (owner: MetafieldSource["owner"]) => (d: DefinitionNode): MetafieldSource => {
    const objectId = d.validations.find((v) => v.name === "metaobject_definition_id")?.value ?? "";
    const object = byId.get(objectId);
    return {
      owner,
      name: d.name,
      namespace: d.namespace,
      key: d.key,
      type: d.type.name,
      ...(object ? { metaobjectFields: object.fieldDefinitions, metaobjectName: object.name } : {}),
    };
  };
  return [...defs.product.nodes.map(toSource("product")), ...defs.variant.nodes.map(toSource("variant"))];
}

const BLOCKLIST_SOURCES_QUERY = `#graphql
  query BlocklistSources {
    collections(first: 250, sortKey: TITLE) { nodes { handle title } }
    productTypes(first: 250) { nodes }
  }`;

/** Collections and product types to choose from in Power tools > Blocklist. */
export async function fetchBlocklistSources(admin: AdminClient) {
  const data = await runQuery<{ collections: { nodes: { handle: string; title: string }[] }; productTypes: { nodes: string[] } }>(
    admin,
    BLOCKLIST_SOURCES_QUERY,
  );
  return {
    collections: data.collections.nodes,
    productTypes: data.productTypes.nodes.filter(Boolean).sort((a, b) => a.localeCompare(b)),
  };
}

const ACCOUNT_SHOP_QUERY = `#graphql
  query AccountShop {
    shop { name email myshopifyDomain primaryDomain { host } plan { publicDisplayName partnerDevelopment } }
  }`;

/** Store details for Settings > Account. */
export async function fetchAccountShop(admin: AdminClient) {
  const data = await runQuery<{
    shop: {
      name: string;
      email: string;
      myshopifyDomain: string;
      primaryDomain: { host: string };
      plan: { publicDisplayName: string; partnerDevelopment: boolean };
    };
  }>(admin, ACCOUNT_SHOP_QUERY);
  const s = data.shop;
  return {
    name: s.name,
    email: s.email,
    domain: s.primaryDomain.host,
    myshopifyDomain: s.myshopifyDomain,
    plan: s.plan.partnerDevelopment ? "Development store" : s.plan.publicDisplayName,
  };
}

// ---------------------------------------------------------------------------
// One product (product detail page)
// ---------------------------------------------------------------------------

function productQuery(mappings: MetafieldMapping[]) {
  return `#graphql
  query FeedProduct($id: ID!) {
    product(id: $id) {
      ${PRODUCT_FIELDS}
      media(first: ${MAX_IMAGES}) { nodes { ... on MediaImage { image { url } } } }
      collections(first: 10) { nodes { handle } }
      ${ownerSelections(mappings, "product")}
      variants(first: ${VARIANTS_PER_PRODUCT}) {
        pageInfo { hasNextPage }
        nodes {
          ${VARIANT_FIELDS}
          ${VARIANT_EXTRAS}
          ${ownerSelections(mappings, "variant")}
        }
      }
    }
  }`;
}

/** One product with the same fields a sync reads, or null when it doesn't exist. */
export async function fetchProductById(
  admin: AdminClient,
  productId: string,
  mappings: MetafieldMapping[] = [],
): Promise<ShopifyProduct | null> {
  const data = await runQuery<{ product: GraphqlProduct | null }>(admin, productQuery(mappings), {
    id: `gid://shopify/Product/${productId}`,
  });
  const p = data.product;
  if (!p) return null;
  return {
    ...baseProduct(p, mappings),
    images: p.media.nodes.map((m) => m.image?.url).filter((u): u is string => !!u),
    collections: p.collections.nodes.map((c) => c.handle),
    variants: p.variants.nodes.slice(0, VARIANTS_PER_PRODUCT).map((v) => toVariant(v, mappings)),
  };
}

/** The first page of active products (up to 50, fewer with metafields): a sample for rule previews. */
export async function fetchProductSample(admin: AdminClient, mappings: MetafieldMapping[] = []): Promise<ShopifyProduct[]> {
  const data = await runQuery<{ products: { nodes: GraphqlProduct[] } }>(admin, productsQuery(mappings), { cursor: null });
  return data.products.nodes.map((p) => ({
    ...baseProduct(p, mappings),
    images: p.media.nodes.map((m) => m.image?.url).filter((u): u is string => !!u),
    collections: p.collections.nodes.map((c) => c.handle),
    variants: p.variants.nodes.slice(0, VARIANTS_PER_PRODUCT).map((v) => toVariant(v, mappings)),
  }));
}
