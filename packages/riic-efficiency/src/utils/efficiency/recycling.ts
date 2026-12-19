import type { RecycleOutputPoolItem, RecycleRules } from "./baseRules";
import type { RecycleItemOutputRate } from "../../types/efficiency";

export const RECYCLE_OUTPUT_PRODUCT = "精英材料";

function greatestCommonDivisor(a: number, b: number): number {
  while (b > 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
}

function extraPoolDrawShare(
  pool: NonNullable<RecycleRules["outputPool"]>,
  normalWeight: number,
): number {
  const weights = new Map<number, number>();
  let advancingWeight = 0;
  for (const { extraPoolValueChange: progress, weight } of pool.normalItems) {
    if (progress <= 0 || weight <= 0) continue;
    weights.set(progress, (weights.get(progress) ?? 0) + weight);
    advancingWeight += weight;
  }
  if (advancingWeight === 0 || pool.extraPoolRequirement <= 0) {
    return 0;
  }

  const unit = [...weights.keys()].reduce(greatestCommonDivisor);
  const requiredSteps = Math.ceil(pool.extraPoolRequirement / unit);
  const advances = Array.from(weights, ([progress, weight]) => ({
    steps: progress / unit,
    weight,
  }));
  const expectedDraws = new Float64Array(requiredSteps + 1);
  for (let remaining = 1; remaining <= requiredSteps; remaining++) {
    let weightedDraws = normalWeight;
    for (const { steps, weight } of advances) {
      weightedDraws += weight * expectedDraws[Math.max(0, remaining - steps)]!;
    }
    expectedDraws[remaining] = weightedDraws / advancingWeight;
  }
  return 1 / (expectedDraws[requiredSteps]! + 1);
}

export function expectedRecycleOutputPerDraw(
  rules: RecycleRules | undefined,
): Array<{ itemId: string; name: string; amount: number }> {
  const pool = rules?.outputPool;
  if (!pool) {
    return [];
  }

  const normalWeight = pool.normalItems.reduce(
    (total, item) => total + item.weight,
    0,
  );
  const extraWeight = pool.extraItems.reduce(
    (total, item) => total + item.weight,
    0,
  );
  if (normalWeight <= 0 || extraWeight <= 0) {
    return [];
  }

  const extraDrawShare = extraPoolDrawShare(pool, normalWeight);
  const normalDrawShare = 1 - extraDrawShare;
  const outputs = new Map<
    string,
    { itemId: string; name: string; amount: number }
  >();

  function addPoolItems(
    items: RecycleOutputPoolItem[],
    weight: number,
    share: number,
  ) {
    items.forEach((item) => {
      const amount = share * (item.weight / weight) * item.count;
      const current = outputs.get(item.itemId);
      outputs.set(item.itemId, {
        itemId: item.itemId,
        name: item.name,
        amount: (current?.amount ?? 0) + amount,
      });
    });
  }

  addPoolItems(pool.normalItems, normalWeight, normalDrawShare);
  addPoolItems(pool.extraItems, extraWeight, extraDrawShare);
  return [...outputs.values()];
}

export function recycleOutputRates(
  rules: RecycleRules | undefined,
  drawRatePerHour: number,
): RecycleItemOutputRate[] {
  return expectedRecycleOutputPerDraw(rules).map((item) => ({
    itemId: item.itemId,
    name: item.name,
    amountPerHour: item.amount * drawRatePerHour,
  }));
}

export function recycleOutputItemSanity(
  rules: RecycleRules | undefined,
  materialValues: Readonly<Record<string, number | null>>,
): number | null {
  const items = expectedRecycleOutputPerDraw(rules);
  const totalAmount = items.reduce((total, item) => total + item.amount, 0);
  if (totalAmount <= 0) {
    return null;
  }

  let totalSanity = 0;
  for (const item of items) {
    const sanity = materialValues[item.itemId];
    if (sanity === undefined || sanity === null) {
      return null;
    }
    totalSanity += sanity * item.amount;
  }
  return totalSanity / totalAmount;
}
