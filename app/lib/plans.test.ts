import { describe, expect, it } from "vitest";
import {
  BILLING_NAMES,
  PAID_PLANS,
  PLANS,
  PLAN_IDS,
  billingName,
  cheapestPlanWith,
  effectiveRefresh,
  planFromBillingName,
  upgradeMessage,
  type PlanId,
} from "./plans";

describe("plans", () => {
  it("defines every plan id", () => {
    for (const id of PLAN_IDS) expect(PLANS[id].id).toBe(id);
  });

  it("prices paid plans from cheapest to most expensive, with two months free on a yearly plan", () => {
    const prices = PAID_PLANS.map((p) => PLANS[p].monthly!);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    for (const p of PAID_PLANS) {
      const { monthly, yearly } = PLANS[p];
      expect(monthly).toBeGreaterThan(0);
      expect(yearly!).toBeLessThan(monthly! * 12);
      expect(yearly!).toBeGreaterThanOrEqual(monthly! * 10 - 1);
    }
  });

  it("charges nothing for Free and the owner's stores, and gives paid plans a trial", () => {
    for (const id of ["free", "owner"] as PlanId[]) expect([PLANS[id].monthly, PLANS[id].yearly]).toEqual([null, null]);
    for (const p of PAID_PLANS) expect(PLANS[p].trialDays).toBeGreaterThan(0);
  });

  it("never takes a feature away on a higher plan", () => {
    const order: PlanId[] = ["free", "grow", "advanced", "plus"];
    const refresh = ["daily", "hourly", "on_change"];
    for (let i = 1; i < order.length; i++) {
      const lo = PLANS[order[i - 1]].limits;
      const hi = PLANS[order[i]].limits;
      for (const k of ["products", "countries", "rules"] as const) {
        if (lo[k] === null) expect(hi[k]).toBeNull();
        else if (hi[k] !== null) expect(hi[k]!).toBeGreaterThanOrEqual(lo[k]!);
      }
      for (const k of ["marketplaces", "customFeeds"] as const) expect(hi[k]).toBeGreaterThanOrEqual(lo[k]);
      for (const k of ["customColumns", "metafields", "importExport", "blocklist", "integrations", "flow", "prioritySupport"] as const) {
        if (lo[k]) expect(hi[k]).toBe(true);
      }
      expect(refresh.indexOf(hi.refresh)).toBeGreaterThanOrEqual(refresh.indexOf(lo.refresh));
    }
  });

  it("gives the owner's stores every feature", () => {
    expect(PLANS.owner.limits).toEqual(PLANS.plus.limits);
    expect(PLANS.owner.limits.products).toBeNull();
    expect(PLANS.owner.limits.refresh).toBe("on_change");
  });

  it("keeps the Free plan small but useful (rules are on every plan)", () => {
    const f = PLANS.free.limits;
    expect([f.products, f.countries]).toEqual([100, 1]);
    expect(f.rules).toBeGreaterThan(0);
    expect(f.marketplaces).toBe(0);
    expect(f.refresh).toBe("daily");
  });
});

describe("billing names", () => {
  it("names each plan and period, and reads the name back", () => {
    expect(billingName("grow", "monthly")).toBe("Grow Monthly");
    expect(billingName("plus", "yearly")).toBe("Plus Yearly");
    expect(planFromBillingName("Advanced Yearly")).toEqual({ plan: "advanced", period: "yearly" });
    for (const p of PAID_PLANS) for (const period of ["monthly", "yearly"] as const) {
      expect(planFromBillingName(billingName(p, period))).toEqual({ plan: p, period });
    }
  });

  it("does not know other names", () => {
    expect(planFromBillingName("Free")).toBeNull();
    expect(planFromBillingName("grow monthly")).toBeNull();
    expect(BILLING_NAMES).toHaveLength(PAID_PLANS.length * 2);
    expect(new Set(BILLING_NAMES).size).toBe(BILLING_NAMES.length);
  });
});

describe("plan helpers", () => {
  it("finds the cheapest plan with a feature", () => {
    expect(cheapestPlanWith((l) => l.importExport)).toBe("grow");
    expect(cheapestPlanWith((l) => l.customColumns)).toBe("advanced");
    expect(cheapestPlanWith((l) => l.refresh === "on_change")).toBe("plus");
    expect(cheapestPlanWith(() => false)).toBe("plus");
  });

  it("caps the refresh to what the plan allows", () => {
    expect(effectiveRefresh("on_change", PLANS.free.limits)).toBe("daily");
    expect(effectiveRefresh("hourly", PLANS.grow.limits)).toBe("daily");
    expect(effectiveRefresh("hourly", PLANS.advanced.limits)).toBe("hourly");
    expect(effectiveRefresh("daily", PLANS.plus.limits)).toBe("daily");
    expect(effectiveRefresh("on_change", PLANS.plus.limits)).toBe("on_change");
  });

  it("writes upgrade messages, keeping brand names capitalised", () => {
    expect(upgradeMessage("Custom feeds", "grow")).toBe("Upgrade to Grow for custom feeds.");
    expect(upgradeMessage("Shopify Flow actions", "advanced")).toBe("Upgrade to Advanced for Shopify Flow actions.");
    expect(upgradeMessage("CSV import", "grow")).toBe("Upgrade to Grow for CSV import.");
  });
});
