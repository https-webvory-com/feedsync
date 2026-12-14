import type { KeyboardEvent } from "react";

const ITEMS = '[role="tab"]:not([disabled]), [role="radio"]:not([disabled])';

/**
 * Arrow-key support for our own tab lists and radio groups (WAI-ARIA): put it on the container's
 * onKeyDown. Left/Up and Right/Down move to the previous / next item, Home and End to the ends;
 * the item gets focus and is selected, like native radio buttons.
 */
export function arrowNav(e: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
  if (!keys.includes(e.key)) return;
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>(ITEMS)];
  const at = items.indexOf(document.activeElement as HTMLElement);
  if (at === -1 || items.length < 2) return;
  e.preventDefault();
  const last = items.length - 1;
  const next =
    e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (at === 0 ? last : at - 1) : at === last ? 0 : at + 1;
  items[next].focus();
  items[next].click();
}
