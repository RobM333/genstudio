import assert from "node:assert/strict";
import { canFreeRemake, fitsAllowance, refillCredits, remakeAllowance, rolloverCap, REMAKE_SHARE, remakeDetail, rolloverDetail } from "../lib/remake";
import { CREDIT_COST_USD, LOWEST_CREDIT_PRICE, PLANS } from "../lib/pricing";

const now = Date.UTC(2026, 11, 3, 12);
const base = { kind: "image" as const, createdAt: now - 3600_000 };

// Free remakes: once per result, within a day, single pictures and videos only.
assert.equal(canFreeRemake(base, now), true);
assert.equal(canFreeRemake({ ...base, kind: "video" }, now), true);
assert.equal(canFreeRemake({ ...base, createdAt: now - 25 * 3600_000 }, now), false, "only within a day");
assert.equal(canFreeRemake({ ...base, used: true }, now), false, "once per result");
assert.equal(canFreeRemake({ ...base, free: true }, now), false, "never a free remake of a free remake");
assert.equal(canFreeRemake({ ...base, project: true }, now), false, "ads, talking videos, Film Set and scripts aren't covered");
assert.equal(canFreeRemake({ ...base, demo: true }, now), false);

// The allowance is a fifth of each plan's monthly credits.
assert.deepEqual(PLANS.map((p) => remakeAllowance(p.id)), [10, 100, 300, 1000]);
assert.equal(fitsAllowance(80, 100), true);
assert.equal(fitsAllowance(130, 100), false);
assert.equal(fitsAllowance(0, 100), false);

// Cost stays bounded: even with every credit and every free remake used, a paid plan's AI cost stays under its price.
for (const p of PLANS.filter((x) => x.monthly > 0)) {
  const worstCost = (p.credits + remakeAllowance(p.id)) * CREDIT_COST_USD;
  const lowestRevenue = p.credits * LOWEST_CREDIT_PRICE;
  assert.ok(worstCost < lowestRevenue * (0.5 + REMAKE_SHARE / 2 + 0.01), `${p.name}: free remakes keep cost bounded`);
}

// Rollover: the refill adds a month's credits but never past two months' worth, and never takes any away.
assert.equal(refillCredits(0, 500), 500);
assert.equal(refillCredits(200, 500), 500);
assert.equal(refillCredits(700, 500), 300);
assert.equal(refillCredits(1000, 500), 0);
assert.equal(refillCredits(1500, 500), 0, "never negative");
assert.equal(refillCredits(20, 50), 50);
assert.equal(rolloverCap("creator"), 1000);

// The Pricing page words match the rules.
assert.match(remakeDetail(), /20%/);
assert.match(rolloverDetail(), /1,000/);
assert.doesNotMatch(remakeDetail() + rolloverDetail(), /no wasted credits|guarantee/i, "no over-promising");

console.log("remake tests passed");
