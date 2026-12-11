import db from "../db.server";

/** Don't ask again for this long after a merchant answers or dismisses the prompt. */
const QUIET_DAYS = 90;

export async function shouldAskFeedback(shop: string): Promise<boolean> {
  const since = new Date(Date.now() - QUIET_DAYS * 24 * 60 * 60 * 1000);
  return (await db.feedback.count({ where: { shop, createdAt: { gte: since } } })) === 0;
}

export function saveFeedback(shop: string, rating: "good" | "bad" | "dismissed", message?: string) {
  return db.feedback.create({
    data: { shop, rating, message: message?.trim().slice(0, 2000) || null },
    select: { id: true },
  });
}
