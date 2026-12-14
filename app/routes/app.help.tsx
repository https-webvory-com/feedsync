import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { saveFeedback } from "../lib/feedback.server";
import { IconTile } from "../components/ui";
import { FAQ, FAQ_COUNT, type Faq, type FaqCategory } from "../features/help/faq";

const ASK_MODAL = "help-ask-modal";

/** Shown before the merchant searches or picks a topic: the questions new merchants ask most. */
const POPULAR = [
  "How do I get my products on Google?",
  "Where do I find my feed URL?",
  "What do Ready, Needs attention, Blocked and Excluded mean?",
  "How often does the feed update?",
  "How do I add my feed to Facebook, TikTok or another channel?",
  "No GTIN or MPN",
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return null;
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const message = String(form.get("message") ?? "").trim();
  if (!message) return { ok: false, message: "Write your question first" };
  await saveFeedback(session.shop, "question", message);
  return { ok: true, message: "Thanks, your question reached the team" };
};

type Entry = { faq: Faq; cat: FaqCategory };

const norm = (s: string) => s.toLowerCase().normalize("NFKD");
const faqText = (f: Faq) => norm([f.q, ...f.a, ...(f.steps ?? [])].join(" "));
const ALL: Entry[] = FAQ.flatMap((cat) => cat.faqs.map((faq) => ({ faq, cat })));

export default function HelpPage() {
  const shopify = useAppBridge();
  const fetcher = useFetcher<typeof action>();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [openQ, setOpenQ] = useState<string | null>(null);
  const [question, setQuestion] = useState("");

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.message) shopify.toast.show(fetcher.data.message, { isError: !fetcher.data.ok });
  }, [fetcher.state, fetcher.data, shopify]);

  const wordsKey = norm(query).split(/\s+/).filter(Boolean).join(" ");
  const searching = wordsKey.length > 0;
  const current = FAQ.find((c) => c.id === topic) ?? null;

  const list: Entry[] = useMemo(() => {
    if (wordsKey) {
      const words = wordsKey.split(" ");
      return ALL.filter((e) => words.every((w) => faqText(e.faq).includes(w)));
    }
    if (topic) return ALL.filter((e) => e.cat.id === topic);
    return POPULAR.map((q) => ALL.find((e) => e.faq.q === q)).filter((e): e is Entry => !!e);
  }, [wordsKey, topic]);

  const heading = searching
    ? `${list.length} ${list.length === 1 ? "answer" : "answers"} for “${query.trim()}”`
    : current
      ? current.title
      : "Popular questions";

  const pickTopic = (id: string) => {
    setTopic((t) => (t === id ? null : id));
    setQuery("");
    setOpenQ(null);
  };

  return (
    <s-page heading="Help" inlineSize="large">
      <s-section accessibilityLabel="Search help">
        <div className="fs-help-hero">
          <IconTile icon="question-circle" tone="info" size="large" />
          <span className="fs-help-hero__title">How can we help?</span>
          <s-text color="subdued">Search {FAQ_COUNT} answers, or pick a topic below.</s-text>
          <div className="fs-help-search">
            <s-search-field
              label="Search help"
              labelAccessibilityVisibility="exclusive"
              placeholder="Try “GTIN”, “Facebook” or “feed URL”"
              value={query}
              onInput={(e) => {
                setQuery(e.currentTarget.value);
                setOpenQ(null);
              }}
            />
          </div>
        </div>
      </s-section>

      <s-section heading="Browse by topic">
        <div className="fs-help-topics fs-stagger">
          {FAQ.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`fs-help-topic fs-tone-${c.tone}`}
              aria-pressed={topic === c.id && !searching}
              onClick={() => pickTopic(c.id)}
            >
              <IconTile icon={c.icon} tone={c.tone} />
              <span className="fs-help-topic__text">
                <span className="fs-help-topic__title">{c.title}</span>
                <span className="fs-help-topic__count">
                  {c.faqs.length} {c.faqs.length === 1 ? "answer" : "answers"}
                </span>
              </span>
            </button>
          ))}
        </div>
      </s-section>

      <s-section accessibilityLabel={heading}>
        <div className="fs-help-panel__head">
          <span className="fs-help-panel__title" aria-live="polite">
            {current && !searching && <IconTile icon={current.icon} tone={current.tone} />}
            {heading}
          </span>
          {(searching || current) && (
            <s-button
              variant="tertiary"
              icon="x"
              onClick={() => {
                setQuery("");
                setTopic(null);
                setOpenQ(null);
              }}
            >
              {searching ? "Clear search" : "Back to popular"}
            </s-button>
          )}
        </div>

        {list.length === 0 ? (
          <div className="fs-ch-empty">
            <IconTile icon="search" tone="neutral" size="large" />
            <s-heading>No answers match</s-heading>
            <s-text color="subdued">Try another word, or ask us and we&apos;ll help.</s-text>
            <s-button variant="primary" icon="chat" commandFor={ASK_MODAL} command="--show">
              Ask us
            </s-button>
          </div>
        ) : (
          <div className="fs-help-qs">
            {list.map(({ faq: f, cat }) => {
              const key = `${cat.id}:${f.q}`;
              const open = openQ === key;
              return (
                <div key={key} className={`fs-help-q${open ? " is-open" : ""}`}>
                  <button type="button" className="fs-help-q__btn" aria-expanded={open} onClick={() => setOpenQ(open ? null : key)}>
                    <span className="fs-help-q__text">{f.q}</span>
                    {(searching || !current) && <span className="fs-help-q__tag">{cat.title}</span>}
                    <span className="fs-help-chev" aria-hidden="true">
                      <s-icon type="chevron-down" size="small" />
                    </span>
                  </button>
                  {open && (
                    <div className="fs-help-a">
                      {f.a.map((p) => (
                        <p key={p}>{p}</p>
                      ))}
                      {f.steps && (
                        <ol className="fs-ch-steps fs-help-steps">
                          {f.steps.map((step, i) => (
                            <li key={step}>
                              <span className="fs-ch-steps__n">{i + 1}</span>
                              <s-text>{step}</s-text>
                            </li>
                          ))}
                        </ol>
                      )}
                      {f.link && (
                        <Link to={f.link.to} className="fs-an-link">
                          {f.link.label}
                          <s-icon type="chevron-right" size="small" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </s-section>

      <s-section accessibilityLabel="Contact">
        <div className="fs-an-suggest fs-help-contact">
          <IconTile icon="chat" tone="magic" />
          <span className="fs-row__body">
            <s-text type="strong">Still stuck?</s-text>
            <s-text color="subdued">Send us your question. It goes straight to the team building FeedSync.</s-text>
          </span>
          <s-stack direction="inline" gap="small">
            <s-button href="/app/analytics" icon="lightbulb">
              Suggest a feature
            </s-button>
            <s-button variant="primary" icon="chat" commandFor={ASK_MODAL} command="--show">
              Ask us
            </s-button>
          </s-stack>
        </div>
      </s-section>

      <s-modal id={ASK_MODAL} heading="Ask us">
        <s-text-area
          label="Your question"
          rows={5}
          maxLength={2000}
          placeholder="What are you trying to do, and what happened?"
          value={question}
          onInput={(e) => setQuestion(e.currentTarget.value)}
        />
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={!question.trim()}
          commandFor={ASK_MODAL}
          command="--hide"
          onClick={() => {
            if (!question.trim()) return;
            fetcher.submit({ message: question }, { method: "post" });
            setQuestion("");
          }}
        >
          Send
        </s-button>
        <s-button slot="secondary-actions" commandFor={ASK_MODAL} command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
