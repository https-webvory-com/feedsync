import { BrandButton } from "./BrandButton";

/** "Sync Shopify" button with the Shopify bag, for actions that read data from Shopify. */
export function ShopifySyncButton({
  loading = false,
  disabled = false,
  onClick,
  children = "Sync Shopify",
}: {
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children?: string;
}) {
  return (
    <BrandButton logo="shopify" loading={loading} loadingText="Syncing…" disabled={disabled} onClick={onClick}>
      {children}
    </BrandButton>
  );
}
