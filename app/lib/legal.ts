/**
 * Who the public pages (privacy policy, landing page) speak for. Set both in the live environment
 * (.env.example); the policy page refuses to show made-up contact details when they are missing.
 */
export const LEGAL_UPDATED = "December 14, 2026";

export function legalContact() {
  return {
    company: process.env.COMPANY_NAME?.trim() || "FeedSync",
    email: process.env.SUPPORT_EMAIL?.trim() || null,
  };
}
