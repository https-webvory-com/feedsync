/** Opens a Polaris modal from a plain element (s-button uses commandFor instead). */
export function showModal(id: string) {
  (document.getElementById(id) as (HTMLElement & { showOverlay?: () => void }) | null)?.showOverlay?.();
}

/**
 * Secondary-style button with a brand logo (Shopify, Google). Looks like a Polaris secondary button;
 * Polaris buttons take icons only, not logos.
 */
export function BrandButton({
  logo,
  children,
  loading = false,
  loadingText,
  disabled = false,
  onClick,
}: {
  logo: "shopify" | "google";
  children: string;
  loading?: boolean;
  loadingText?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="fs-btn" onClick={onClick} disabled={disabled || loading} aria-busy={loading}>
      {loading ? (
        <span className="fs-btn__spinner" aria-hidden="true" />
      ) : (
        <img className="fs-btn__logo" src={logo === "shopify" ? "/brand/shopify-bag.svg" : "/brand/google-g.svg"} alt="" width={16} height={16} />
      )}
      <span>{loading ? (loadingText ?? children) : children}</span>
    </button>
  );
}
