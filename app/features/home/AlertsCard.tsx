import { Link } from "react-router";
import { IconTile } from "../../components/ui";
import type { Alert } from "../../lib/alerts.server";

const ICON = { critical: "alert-circle", warning: "alert-triangle", info: "info" } as const;

/** Home: up to three things that went wrong lately, each with its next step and a close button. */
export function AlertsCard({ alerts, onDismiss }: { alerts: Alert[]; onDismiss: (key: string) => void }) {
  if (!alerts.length) return null;
  return (
    <s-section accessibilityLabel="Needs your attention">
      <div className="fs-alerts">
        <s-text type="strong">Needs your attention</s-text>
        <div className="fs-list">
          {alerts.map((a) => (
            <div key={a.key} className={`fs-row fs-row--static fs-alert fs-tone-${a.tone}`}>
              <IconTile icon={ICON[a.tone]} tone={a.tone} />
              <span className="fs-row__body">
                <s-text type="strong">{a.title}</s-text>
                <s-text color="subdued">{a.body}</s-text>
              </span>
              {a.action &&
                (a.action.external ? (
                  <s-button icon="external" href={a.action.to} target="_blank">
                    {a.action.label}
                  </s-button>
                ) : (
                  <Link to={a.action.to} className="fs-an-link">
                    {a.action.label}
                    <s-icon type="chevron-right" size="small" />
                  </Link>
                ))}
              <s-button variant="tertiary" icon="x" accessibilityLabel={`Close: ${a.title}`} onClick={() => onDismiss(a.key)} />
            </div>
          ))}
        </div>
      </div>
    </s-section>
  );
}
