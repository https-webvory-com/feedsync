import db from "../db.server";
import type { CachedFeedItem } from "./feed";
import { READY_SCORE } from "./feed";

/**
 * Feed health over time (Analytics chart, Home alerts). One record per shop per day, kept in
 * FeedActivity (type "health", name = YYYY-MM-DD, message = JSON) so no new table is needed.
 * The last sync of the day wins. Kept 120 days.
 */

export interface HealthPoint {
  day: string; // YYYY-MM-DD (UTC)
  score: number;
  readyPercent: number;
  ready: number;
  attention: number;
  blocked: number;
  excluded: number;
  items: number;
}

const KEEP_DAYS = 120;

export function healthOf(items: CachedFeedItem[], day = new Date().toISOString().slice(0, 10)): HealthPoint {
  const p: HealthPoint = { day, score: 0, readyPercent: 0, ready: 0, attention: 0, blocked: 0, excluded: 0, items: 0 };
  let sum = 0;
  for (const item of items) {
    if (item.excluded) {
      p.excluded++;
      continue;
    }
    p.items++;
    sum += item.score;
    if (item.issues.some((i) => i.severity === "error")) p.blocked++;
    else if (item.score < READY_SCORE) p.attention++;
    else p.ready++;
  }
  p.score = p.items ? Math.round(sum / p.items) : 0;
  p.readyPercent = p.items ? Math.round((p.ready / p.items) * 100) : 0;
  return p;
}

export async function recordHealth(shop: string, point: HealthPoint) {
  const message = JSON.stringify(point);
  const existing = await db.feedActivity.findFirst({ where: { shop, type: "health", name: point.day }, select: { id: true } });
  if (existing) {
    await db.feedActivity.update({ where: { id: existing.id }, data: { message, rows: point.score, createdAt: new Date() }, select: { id: true } });
  } else {
    await db.feedActivity.create({ data: { shop, type: "health", name: point.day, status: "completed", rows: point.score, message }, select: { id: true } });
  }
  const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000);
  await db.feedActivity.deleteMany({ where: { shop, type: "health", createdAt: { lt: cutoff } } });
}

/** Oldest first. */
export async function getHealthHistory(shop: string, days = 90): Promise<HealthPoint[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const rows = await db.feedActivity.findMany({
    where: { shop, type: "health", name: { gte: since } },
    orderBy: { name: "asc" },
    select: { message: true },
  });
  const out: HealthPoint[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.message ?? "") as HealthPoint);
    } catch {
      // skip a damaged row
    }
  }
  return out;
}
