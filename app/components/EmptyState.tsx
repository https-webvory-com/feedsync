export interface EmptyStateProps {
  heading: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}

export function EmptyState({ heading, description, actionLabel, actionHref }: EmptyStateProps) {
  return (
    <s-box padding="large" borderWidth="base" borderRadius="base" background="subdued">
      <s-stack direction="block" gap="small" alignItems="center">
        <s-heading>{heading}</s-heading>
        <s-paragraph>{description}</s-paragraph>
        {actionLabel && actionHref && (
          <s-button variant="primary" href={actionHref}>
            {actionLabel}
          </s-button>
        )}
      </s-stack>
    </s-box>
  );
}
