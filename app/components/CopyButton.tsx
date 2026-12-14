import { useEffect, useRef, useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";

const COPIED_MS = 2000;

/** Copies text; `copied` stays true for 2 seconds so the button itself can confirm it. */
export function useCopy() {
  const shopify = useAppBridge();
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    } catch {
      shopify.toast.show("Couldn't copy. Select the text and copy it.", { isError: true });
    }
  };
  return { copied, copy };
}

export interface CopyButtonProps {
  text: string;
  label?: string;
  variant?: "secondary" | "primary" | "tertiary";
  disabled?: boolean;
  accessibilityLabel?: string;
}

/**
 * Copy button that confirms in place: it turns green and says "Copied" for 2 seconds (no toast).
 * Styled like a Polaris button (.fs-copy in app.css).
 */
export function CopyButton({ text, label = "Copy", variant = "secondary", disabled, accessibilityLabel }: CopyButtonProps) {
  const { copied, copy } = useCopy();
  const done = copied === text;
  return (
    <button
      type="button"
      className={`fs-copy fs-copy--${variant}${done ? " is-copied" : ""}`}
      disabled={disabled}
      aria-label={done ? "Copied" : accessibilityLabel}
      onClick={() => copy(text)}
    >
      <s-icon type={done ? "check" : "clipboard"} size="small" />
      <span>{done ? "Copied" : label}</span>
      <span className="fs-visually-hidden" aria-live="polite">
        {done ? "Copied to clipboard" : ""}
      </span>
    </button>
  );
}
