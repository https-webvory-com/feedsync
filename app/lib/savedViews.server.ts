import db from "../db.server";

const MAX_VIEWS = 20;
const MAX_NAME = 40;

export function listSavedViews(shop: string) {
  return db.savedView.findMany({
    where: { shop },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, params: true },
  });
}

/** Stores the table's filters and sort under a name. `params` is a URL query string. */
export async function createSavedView(shop: string, name: string, params: string) {
  const clean = name.trim().slice(0, MAX_NAME);
  if (!clean) return { ok: false as const, message: "Give the view a name" };
  if ((await db.savedView.count({ where: { shop } })) >= MAX_VIEWS) {
    return { ok: false as const, message: `You can save up to ${MAX_VIEWS} views` };
  }
  const query = new URLSearchParams(params);
  query.delete("page");
  query.delete("sv");
  const view = await db.savedView.create({ data: { shop, name: clean, params: query.toString() } });
  return { ok: true as const, message: `View "${clean}" saved`, id: view.id };
}

export async function deleteSavedView(shop: string, id: string) {
  await db.savedView.deleteMany({ where: { shop, id } });
  return { ok: true as const, message: "View deleted" };
}
