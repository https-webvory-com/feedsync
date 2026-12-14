/** "5 min ago" style time. Computed on the server so it renders the same on the client. */
export function timeAgo(date: Date | null): string {
  if (!date) return "Never";
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** "981.00 CHF" -> "CHF 981.00"; falls back to the raw text. One fixed locale, so server and browser render the same text. */
export function formatPrice(price: string, locale = "en-US"): string {
  const [value, currency] = price.split(" ");
  const n = Number(value);
  if (!currency || !Number.isFinite(n)) return price;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(n);
  } catch {
    return price;
  }
}

/** Ask Shopify's image CDN for a small rendition so table thumbnails load fast. */
export function thumbnailUrl(src: string | undefined, width = 80): string | undefined {
  if (!src) return undefined;
  try {
    const url = new URL(src);
    if (!url.hostname.endsWith("shopify.com")) return src;
    url.searchParams.set("width", String(width));
    return url.toString();
  } catch {
    return src;
  }
}
