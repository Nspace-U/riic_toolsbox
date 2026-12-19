import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const vite = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  logLevel: "error",
});

try {
  const [
    { buildRecycleRules, getRiicEfficiencyCatalog },
    {
      calculateEfficiency,
      expectedRecycleOutputPerDraw,
      recycleOutputItemSanity,
    },
  ] = await Promise.all([
    vite.ssrLoadModule("/src/adapters/riicEfficiencyData.ts"),
    vite.ssrLoadModule("/packages/riic-efficiency/src/index.ts"),
  ]);
  const [buildingData, itemTable] = await Promise.all(
    ["building_data", "item_table"].map(async (name) =>
      JSON.parse(
        await readFile(
          `public/assets/gamedata/latest/excel/${name}.json`,
          "utf8",
        ),
      ),
    ),
  );
  const originalNow = Date.now;
  Date.now = () => Date.parse("2026-11-04T00:00:00Z");
  let rules;
  try {
    rules = buildRecycleRules(buildingData, itemTable);
  } finally {
    Date.now = originalNow;
  }
  assert.ok(rules, "实际游戏数据应能生成回收站规则");
  assert.deepEqual(
    rules.phases.map((phase) => phase.maxStationedNum),
    [1, 2, 2],
  );

  for (const [requirement, progressWeights, expectedShare] of [
    [10000, { 500: 1 }, 1 / 21],
    [10000, { 650: 1 }, 1 / 17],
    [5, { 0: 1, 3: 2, 6: 1 }, 9 / 29],
    [5, { 0: 1 }, 0],
  ]) {
    const testRules = {
      ...rules,
      outputPool: {
        ...rules.outputPool,
        extraPoolRequirement: requirement,
        normalItems: Object.entries(progressWeights).map(
          ([progress, weight]) => ({
            itemId: "normal",
            name: "普通材料",
            count: 1,
            weight,
            extraPoolValueChange: Number(progress),
          }),
        ),
        extraItems: [
          {
            itemId: "extra",
            name: "额外材料",
            count: 1,
            weight: 1,
            extraPoolValueChange: 0,
          },
        ],
      },
    };
    const extra = expectedRecycleOutputPerDraw(testRules).find(
      (item) => item.itemId === "extra",
    );
    assert.ok(
      Math.abs(extra.amount - expectedShare) < 1e-12,
      `阈值 ${requirement}，进度权重 ${JSON.stringify(progressWeights)}，额外池占比应为 ${expectedShare}，实际为 ${extra.amount}`,
    );
    const sanity = recycleOutputItemSanity(testRules, { normal: 1, extra: 2 });
    assert.ok(Math.abs(sanity - (1 + expectedShare)) < 1e-12);
  }

  const catalog = getRiicEfficiencyCatalog(rules);
  const extraShare = 1 / (19.464852847625867 + 1);
  for (const [index, baseEfficiency] of [100, 100, 120].entries()) {
    const result = calculateEfficiency(
      {
        layout: [{ type: "recycle", level: index + 1 }],
        plans: [{ duration: 1440, rooms: { recycle: [{ operators: [] }] } }],
      },
      { catalog, ruleset: catalog.ruleset },
    );
    const facility = result.plans[0].facilities[0];
    assert.equal(facility.baseEfficiency, baseEfficiency);
    assert.ok(
      Math.abs(facility.production.amountPerDay - baseEfficiency / 200) < 1e-9,
    );
    const crystal = result.recycleOutputs.find(
      (item) => item.name === "晶体电子单元",
    );
    assert.ok(crystal, "产出明细中应含有晶体电子单元");
    assert.ok(
      Math.abs(
        crystal.amountPerDay - (baseEfficiency / 200) * extraShare * 0.0168,
      ) < 1e-12,
      "晶体电子单元仅从额外池产出，日均数量应符合保底清零后的长期占比",
    );
  }
  console.log("回收站真实数据与产出检查通过");
} finally {
  await vite.close();
}
