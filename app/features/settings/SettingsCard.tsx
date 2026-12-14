import type { ReactNode } from "react";
import { IconTile, type Tone } from "../../components/ui";

export interface SettingsCardProps {
  id: string;
  heading: string;
  icon: string;
  tone: Tone;
  /** One short line. */
  description: string;
  learnMore?: string;
  badge?: string;
  badgeTone?: "info" | "success" | "warning" | "critical" | "neutral";
  /** Optional control on the right of the heading (e.g. a single action button). */
  action?: ReactNode;
  children?: ReactNode;
}

/** Settings block: colour icon, heading, one short line, Learn more or an action, then controls. */
export function SettingsCard({ id, heading, icon, tone, description, learnMore, badge, badgeTone = "info", action, children }: SettingsCardProps) {
  return (
    <div id={id} className={`fs-anchor fs-tone-${tone}`}>
      <s-section>
        <s-stack direction="block" gap="base">
          <div className="fs-card-head">
            <IconTile icon={icon} tone={tone} />
            <span className="fs-card-head__text">
              <span className="fs-card-head__title">
                <s-heading>{heading}</s-heading>
                {badge && <s-badge tone={badgeTone}>{badge}</s-badge>}
              </span>
              <s-text color="subdued">{description}</s-text>
            </span>
            {action}
            {!action && learnMore && (
              <s-link href={learnMore} target="_blank">
                Learn more
              </s-link>
            )}
          </div>
          {children}
        </s-stack>
      </s-section>
    </div>
  );
}
