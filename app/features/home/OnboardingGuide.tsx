import { useState, type ReactNode } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";
import { Meter } from "../../components/ui";

export type GuideStepId = "sync" | "fix" | "google" | "settings" | "channels";

export interface OnboardingGuideProps {
  done: Record<GuideStepId, boolean>;
  itemCount: number;
  blocked: number;
  feedUrl: string;
  /** "3 h ago" when Google has fetched the feed, else null. */
  googleRead: string | null;
  channelsOn: number;
  syncing: boolean;
  pending: string | null;
  onSync: () => void;
  onMark: (step: GuideStepId, done: boolean) => void;
  onHide: () => void;
}

const ORDER: GuideStepId[] = ["sync", "fix", "google", "settings", "channels"];

/**
 * Home setup guide: five steps from first sync to more channels. Most steps tick themselves off from
 * real data (products synced, nothing blocked, Google fetched the feed, a channel turned on); the
 * merchant can mark the others done. Compact by default (one row of step chips and the next action);
 * a chip opens that step's details underneath, so Home's own content stays near the top.
 */
export function OnboardingGuide(p: OnboardingGuideProps) {
  const shopify = useAppBridge();
  const next = ORDER.find((s) => !p.done[s]) ?? null;
  const [open, setOpen] = useState<GuideStepId | null>(null);
  const doneCount = ORDER.filter((s) => p.done[s]).length;
  const allDone = doneCount === ORDER.length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.feedUrl);
      shopify.toast.show("Feed URL copied");
    } catch {
      shopify.toast.show("Couldn't copy. Select the URL and copy it manually.", { isError: true });
    }
  };

  const steps: Record<GuideStepId, { title: string; short: string; doneText: string; body: ReactNode; optional?: boolean }> = {
    sync: {
      title: "Bring in your products",
      short: "Sync products",
      doneText: `${p.itemCount.toLocaleString()} variants synced from Shopify`,
      body: (
        <>
          <s-text color="subdued">FeedSync reads every active product and turns each variant into a Google listing.</s-text>
          <span className="fs-ob-actions">
            <s-button variant="primary" icon="refresh" loading={p.syncing} onClick={p.onSync}>
              Sync now
            </s-button>
          </span>
        </>
      ),
    },
    fix: {
      title: "Fix blocked variants",
      short: "Fix blocked",
      doneText: "Nothing is blocked",
      body: (
        <>
          <s-text color="subdued">
            {p.blocked.toLocaleString()} variants have errors Google rejects, like a missing image or price. Each fix puts a
            product back in front of shoppers.
          </s-text>
          <span className="fs-ob-actions">
            <s-button variant="primary" href="/app/products?view=blocked">
              Review blocked variants
            </s-button>
          </span>
        </>
      ),
    },
    google: {
      title: "Add your feed to Google Merchant Center",
      short: "Add to Google",
      doneText: p.googleRead ? `Google read your feed ${p.googleRead.toLowerCase()}` : "Marked as done",
      body: (
        <>
          <ol className="fs-ob-list">
            <li>In Merchant Center, open Settings, then Data sources, and add a product source.</li>
            <li>Choose “Add products from a file”, then “Enter a link to your file”.</li>
            <li>Paste this URL and set the fetch to daily.</li>
          </ol>
          <code className="fs-ch-url__code">{p.feedUrl}</code>
          <span className="fs-ob-actions">
            <s-button variant="primary" icon="clipboard" onClick={copy}>
              Copy feed URL
            </s-button>
            <s-button icon="external" href="https://merchants.google.com" target="_blank">
              Open Merchant Center
            </s-button>
            <s-button variant="tertiary" loading={p.pending === "google"} onClick={() => p.onMark("google", true)}>
              I&apos;ve added it
            </s-button>
          </span>
          <s-text color="subdued">This ticks itself off when Google first reads your feed.</s-text>
        </>
      ),
    },
    settings: {
      title: "Check countries and language",
      short: "Check settings",
      doneText: "Feed settings checked",
      body: (
        <>
          <s-text color="subdued">Make sure your target countries, language and UTM tags are right before Google reviews your products.</s-text>
          <span className="fs-ob-actions">
            <s-button variant="primary" href="/app/settings?page=configuration">
              Open feed settings
            </s-button>
            <s-button variant="tertiary" loading={p.pending === "settings"} onClick={() => p.onMark("settings", true)}>
              Looks good
            </s-button>
          </span>
        </>
      ),
    },
    channels: {
      title: "Reach more shoppers",
      short: "More channels",
      optional: true,
      doneText: p.channelsOn ? `${p.channelsOn} more ${p.channelsOn === 1 ? "channel" : "channels"} on` : "Skipped for now",
      body: (
        <>
          <s-text color="subdued">Send the same feed to Facebook & Instagram, TikTok, Pinterest, Bing, Snapchat or X in a few clicks.</s-text>
          <span className="fs-ob-actions">
            <s-button variant="primary" href="/app/channels">
              Open Channels
            </s-button>
            <s-button variant="tertiary" loading={p.pending === "channels"} onClick={() => p.onMark("channels", true)}>
              Skip
            </s-button>
          </span>
        </>
      ),
    },
  };

  /** The one obvious next thing to do, as the strip's main button. */
  const nextAction: Record<GuideStepId, ReactNode> = {
    sync: (
      <s-button variant="primary" icon="refresh" loading={p.syncing} onClick={p.onSync}>
        Sync products
      </s-button>
    ),
    fix: (
      <s-button variant="primary" href="/app/products?view=blocked">
        {`Fix ${p.blocked.toLocaleString()} blocked`}
      </s-button>
    ),
    google: (
      <s-button variant="primary" onClick={() => setOpen("google")}>
        Add feed to Google
      </s-button>
    ),
    settings: (
      <s-button variant="primary" onClick={() => setOpen("settings")}>
        Check settings
      </s-button>
    ),
    channels: (
      <s-button variant="primary" onClick={() => setOpen("channels")}>
        Add channels
      </s-button>
    ),
  };

  const current = open ? steps[open] : null;

  return (
    <s-section accessibilityLabel="Setup guide">
      <div className="fs-ob">
        <div className="fs-ob__bar">
          <span className="fs-ob__titles">
            <span className="fs-ob__title">{allDone ? "You're all set" : "Set up FeedSync"}</span>
            <span className="fs-ob__count">
              {doneCount} of {ORDER.length} done
            </span>
            <span className="fs-ob__meter">
              <Meter percent={(doneCount / ORDER.length) * 100} tone="success" />
            </span>
          </span>

          <ol className="fs-ob-stepper" aria-label="Setup steps">
            {ORDER.map((id, i) => {
              const isDone = p.done[id];
              const state = isDone ? "is-done" : next === id ? "is-next" : "is-todo";
              return (
                <li key={id} className={`fs-ob-stepper__item ${state}`}>
                  {i > 0 && <span className={`fs-ob-stepper__line${p.done[ORDER[i - 1]] ? " is-done" : ""}`} aria-hidden="true" />}
                  <button
                    type="button"
                    aria-expanded={open === id}
                    aria-controls="ob-detail"
                    className="fs-ob-stepper__step"
                    title={isDone ? steps[id].doneText : steps[id].title}
                    onClick={() => setOpen(open === id ? null : id)}
                  >
                    <span className="fs-ob-stepper__dot" aria-hidden="true">
                      {isDone ? <s-icon type="check" size="small" /> : i + 1}
                    </span>
                    <span className="fs-ob-stepper__label">{steps[id].short}</span>
                    <span className="fs-visually-hidden">{isDone ? ", done" : next === id ? ", next step" : ""}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <span className="fs-ob__end">
            {next && !open && nextAction[next]}
            <s-button variant="tertiary" icon="x" accessibilityLabel="Hide setup guide" onClick={p.onHide} />
          </span>
        </div>

        {open && current && (
          <div id="ob-detail" className="fs-ob__detail">
            <span className="fs-ob__detail-title">
              {current.title}
              {current.optional && !p.done[open] && <span className="fs-help-q__tag">Optional</span>}
            </span>
            {p.done[open] ? (
              <>
                <s-text color="subdued">{current.doneText}.</s-text>
                {open !== "sync" && open !== "fix" && !(open === "google" && p.googleRead) && !(open === "channels" && p.channelsOn) && (
                  <span className="fs-ob-actions">
                    <s-button variant="tertiary" onClick={() => p.onMark(open, false)}>
                      Mark as not done
                    </s-button>
                  </span>
                )}
              </>
            ) : (
              current.body
            )}
          </div>
        )}
      </div>
    </s-section>
  );
}
