import { useState } from "react";
import { countryName } from "./locales";

/**
 * Round country flag from /public/flags (MIT, country-flag-icons, 1x1 set). Self-hosted so no
 * third-party requests; emoji flags don't render on Windows. Falls back to the ISO code badge.
 */
export function CountryFlag({ code, size = 30 }: { code: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="fs-country__code" style={{ width: size, height: size }}>
        {code}
      </span>
    );
  }
  return (
    <img
      className="fs-flag"
      src={`/flags/${code}.svg`}
      alt={countryName(code)}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

/** Flag image URL for places that take a URL (dropdown options). */
export const flagUrl = (code: string) => `/flags/${code}.svg`;
