import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/**
 * Loading placeholders shaped like each page, so the layout does not jump when data arrives.
 * Shown while a page's loader runs (see `routes/app.tsx`) and inside the products table.
 */

/** One grey shimmer block. */
export function Sk({ w = "100%", h = 12, round = false, style }: { w?: string | number; h?: number; round?: boolean; style?: CSSProperties }) {
  return <span className={`fs-sk${round ? " fs-sk--round" : ""}`} style={{ inlineSize: w, blockSize: h, ...style }} />;
}

function SkCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`fs-sk-card ${className}`}>{children}</div>;
}

/** Heading block of a card: icon tile, title and one line of text. */
function SkCardHead({ action = false }: { action?: boolean }) {
  return (
    <div className="fs-sk-row">
      <Sk w={32} h={32} />
      <div className="fs-sk-col">
        <Sk w="34%" h={14} />
        <Sk w="62%" />
      </div>
      {action && <Sk w={96} h={28} />}
    </div>
  );
}

export function SkStatGrid({ count = 4, compact = false }: { count?: number; compact?: boolean }) {
  return (
    <div className={`fs-stat-grid${compact ? " fs-stat-grid--compact" : ""}`}>
      {Array.from({ length: count }, (_, i) => (
        compact ? (
          <SkCard key={i} className="fs-sk-card--compact">
            <div className="fs-sk-row">
              <Sk w={40} h={40} />
              <div className="fs-sk-col" style={{ gap: 8 }}>
                <Sk w="40%" h={12} />
                <Sk w="55%" h={18} />
              </div>
            </div>
          </SkCard>
        ) : (
          <SkCard key={i}>
            <div className="fs-sk-row">
              <Sk w={28} h={28} />
              <Sk w="45%" h={14} />
            </div>
            <Sk w="38%" h={26} />
            <Sk w="70%" />
          </SkCard>
        )
      ))}
    </div>
  );
}

/** Rows for the products table while a filter, sort or page change loads. */
export function SkTableRows({ rows = 8 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <s-table-row key={i}>
          <s-table-cell>
            <Sk w={16} h={16} />
          </s-table-cell>
          <s-table-cell>
            <div className="fs-sk-row">
              <Sk w={40} h={40} />
              <div className="fs-sk-col">
                <Sk w={180 - (i % 3) * 30} h={13} />
                <Sk w={110} />
              </div>
            </div>
          </s-table-cell>
          <s-table-cell>
            <Sk w={56} />
          </s-table-cell>
          <s-table-cell>
            <Sk w={44} />
          </s-table-cell>
          <s-table-cell>
            <Sk w={28} />
          </s-table-cell>
          <s-table-cell>
            <Sk w={72} h={20} round />
          </s-table-cell>
          <s-table-cell>
            <Sk w={140 - (i % 2) * 40} />
          </s-table-cell>
        </s-table-row>
      ))}
    </>
  );
}

/** Wrapper: announces loading once and fades in after a short delay, so fast loads never flash. */
function SkPage({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <s-page heading={heading} inlineSize="large">
      <div className="fs-sk-page" role="status" aria-busy="true" aria-label={`Loading ${heading}`}>
        {children}
      </div>
    </s-page>
  );
}

export function HomeSkeleton() {
  return (
    <SkPage heading="Home">
      <SkCard className="fs-sk-hero">
        <Sk w={132} h={132} round />
        <div className="fs-sk-col">
          <Sk w="55%" h={20} />
          <Sk w="80%" />
          <Sk w="40%" />
          <Sk w="100%" h={10} round style={{ marginBlockStart: 8 }} />
          <div className="fs-sk-row">
            <Sk w={80} />
            <Sk w={96} />
            <Sk w={70} />
          </div>
        </div>
      </SkCard>
      <SkStatGrid />
      <SkCard>
        <Sk w="22%" h={14} />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="fs-sk-row fs-sk-line">
            <Sk w={28} h={28} />
            <div className="fs-sk-col">
              <Sk w={`${50 - i * 6}%`} h={13} />
              <Sk w="30%" />
            </div>
            <Sk w={64} h={24} />
          </div>
        ))}
      </SkCard>
    </SkPage>
  );
}

export function ProductsSkeleton() {
  return (
    <SkPage heading="Products">
      <div className="fs-sk-row">
        <Sk w={220} />
        <span style={{ flex: 1 }} />
        <Sk w={150} h={28} />
        <Sk w={170} h={28} />
      </div>
      <SkCard>
        <Sk w="18%" h={14} />
        <SkStatGrid />
      </SkCard>
      <SkCard>
        <div className="fs-sk-row">
          {[60, 70, 120, 80, 70].map((w, i) => (
            <Sk key={i} w={w} h={24} />
          ))}
        </div>
        <div className="fs-sk-row">
          <Sk w="40%" h={30} />
          <Sk w={110} h={30} />
          <Sk w={110} h={30} />
          <Sk w={110} h={30} />
        </div>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="fs-sk-row fs-sk-line">
            <Sk w={16} h={16} />
            <Sk w={40} h={40} />
            <div className="fs-sk-col">
              <Sk w={`${40 - (i % 3) * 6}%`} h={13} />
              <Sk w="22%" />
            </div>
            <Sk w={56} />
            <Sk w={72} h={20} round />
            <Sk w={120} />
          </div>
        ))}
      </SkCard>
    </SkPage>
  );
}

/** Right-hand side of Settings: a few cards. Also used when switching settings pages. */
export function SettingsPanelSkeleton() {
  return (
    <div className="fs-settings-form" role="status" aria-busy="true" aria-label="Loading settings">
      {[3, 1, 2].map((lines, i) => (
        <SkCard key={i}>
          <SkCardHead action={i === 1} />
          {lines > 1 && (
            <div className="fs-sk-grid">
              {Array.from({ length: lines + 1 }, (_, j) => (
                <Sk key={j} h={52} />
              ))}
            </div>
          )}
        </SkCard>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <SkPage heading="Settings">
      <div className="fs-sk-row fs-sk-tabs">
        <Sk w={90} h={18} />
        <Sk w={120} h={18} />
      </div>
      <SkStatGrid compact />
      <div className="fs-settings">
        <div className="fs-sk-col">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="fs-sk-row" style={{ padding: "7px 10px" }}>
              <Sk w={26} h={26} />
              <Sk w={`${70 - (i % 3) * 12}%`} />
            </div>
          ))}
        </div>
        <SettingsPanelSkeleton />
      </div>
    </SkPage>
  );
}

export function ProductDetailSkeleton() {
  return (
    <SkPage heading="Product">
      <SkCard>
        <div className="fs-sk-row">
          <Sk w={260} h={320} />
          <div className="fs-sk-col" style={{ gap: 10 }}>
            <Sk w="55%" h={20} />
            <Sk w="35%" />
            <Sk w="80%" h={10} />
            <Sk w="60%" />
          </div>
        </div>
      </SkCard>
      <SkCard>
        <Sk w="14%" h={14} />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="fs-sk-row fs-sk-line">
            <Sk w={32} h={32} />
            <div className="fs-sk-col">
              <Sk w={`${50 - i * 8}%`} h={13} />
              <Sk w="40%" />
            </div>
          </div>
        ))}
      </SkCard>
      <SkCard>
        <div className="fs-sk-row" style={{ alignItems: "flex-start" }}>
          <div className="fs-sk-col" style={{ maxWidth: 280 }}>
            {Array.from({ length: 6 }, (_, i) => (
              <Sk key={i} h={32} />
            ))}
          </div>
          <div className="fs-sk-col">
            <Sk h={110} />
            {Array.from({ length: 6 }, (_, i) => (
              <Sk key={i} h={18} />
            ))}
          </div>
        </div>
      </SkCard>
    </SkPage>
  );
}

export function AnalyticsSkeleton() {
  return (
    <SkPage heading="Analytics">
      <SkCard>
        <Sk w="18%" h={14} />
        <div className="fs-sk-row">
          <Sk w={200} h={32} />
          <Sk w={280} h={32} />
        </div>
        <SkStatGrid />
        <div className="fs-sk-grid">
          <Sk h={200} />
          <Sk h={200} />
        </div>
      </SkCard>
      <SkCard>
        <Sk w="12%" h={14} />
        <div className="fs-sk-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <Sk key={i} h={260} />
          ))}
        </div>
      </SkCard>
    </SkPage>
  );
}

/** Skeleton for a route path, or null when the page has none (it then keeps the old page). */
export function skeletonFor(pathname: string): ReactNode {
  const path = pathname.replace(/\/+$/, "");
  if (path === "/app") return <HomeSkeleton />;
  if (path === "/app/products") return <ProductsSkeleton />;
  if (path === "/app/settings") return <SettingsSkeleton />;
  if (path === "/app/analytics") return <AnalyticsSkeleton />;
  if (/^\/app\/products\/\d+$/.test(path)) return <ProductDetailSkeleton />;
  return null;
}

/**
 * True once `active` has stayed true for `delayMs`. Keyed by `key`, so a new target restarts the
 * wait. Keeps quick loads from flashing a skeleton.
 */
export function useDelayedFlag(active: boolean, key: string, delayMs = 150) {
  // Each new loading period gets its own id, so the wait starts again every time.
  const [wasActive, setWasActive] = useState(active);
  const [run, setRun] = useState(0);
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setRun((r) => r + 1);
  }
  const runKey = `${key}:${run}`;
  const [readyKey, setReadyKey] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setReadyKey(runKey), delayMs);
    return () => clearTimeout(t);
  }, [active, runKey, delayMs]);
  return active && readyKey === runKey;
}
