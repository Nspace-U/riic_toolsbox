import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const skillRoot = path.join(
  projectRoot,
  "packages",
  "riic-efficiency",
  "data",
  "operators",
);
const termsData = JSON.parse(
  await readFile(
    path.join(projectRoot, "packages", "riic-efficiency", "data", "terms.json"),
    "utf8",
  ),
);
const gamedataConst = JSON.parse(
  await readFile(
    path.join(
      projectRoot,
      "public",
      "assets",
      "gamedata",
      "latest",
      "excel",
      "gamedata_const.json",
    ),
    "utf8",
  ),
);
const characterTable = JSON.parse(
  await readFile(
    path.join(
      projectRoot,
      "public",
      "assets",
      "gamedata",
      "latest",
      "excel",
      "character_table.json",
    ),
    "utf8",
  ),
);

const expectedOperatorIds = Object.entries(characterTable)
  .filter(([id, character]) => id.startsWith("char_") && character?.name)
  .map(([id]) => id)
  .sort();
const actualOperatorIds = (await readdir(skillRoot))
  .filter((fileName) => fileName.endsWith(".json"))
  .map((fileName) => fileName.slice(0, -5))
  .sort();
assert.deepEqual(actualOperatorIds, expectedOperatorIds);
assert.equal(characterTable.char_300_phenxi.rarity, "TIER_6");
assert.equal(characterTable.char_4152_morphs.branch, "塑灵术师");
assert.equal(termsData.schemaVersion, 2);
assert.deepEqual(
  Object.keys(termsData.terms).sort(),
  [...Object.keys(gamedataConst.termDescriptionDict), "cc.c.clinician"].sort(),
);
assert.equal(termsData.terms["cc.c.clinician"].name, "行医");
assert.deepEqual(
  termsData.terms["cc.c.clinician"].members,
  Object.values(characterTable)
    .filter((character) => character?.name && character.branch === "行医")
    .map((character) => character.name),
);
assert.deepEqual(
  termsData.terms["cc.g.sp"].members,
  Object.entries(characterTable)
    .filter(
      ([id, character]) =>
        id.startsWith("char_") && character?.name && character.isSpChar,
    )
    .map(([, character]) => character.name),
);

const cases = [
  ["char_010_chen", "德才兼备", "cc.g.lgd"],
  ["char_197_poca", "学生会会长", "cc.g.ussg"],
  ["char_1011_lava2", "异格者", "cc.g.sp"],
  ["char_1021_kroos2", "异格者", "cc.g.sp"],
  ["char_1024_hbisc2", "异格者", "cc.g.sp"],
  ["char_456_ash", "彩虹小队", "cc.g.R6"],
  ["char_457_blitz", "彩虹小队", "cc.g.R6"],
  ["char_458_rfrost", "彩虹小队", "cc.g.R6"],
  ["char_459_tachak", "彩虹小队", "cc.g.R6"],
  ["char_206_gnosis", "幕后指挥", "cc.g.karlan"],
];

const morphs = JSON.parse(
  await readFile(path.join(skillRoot, "char_4152_morphs.json"), "utf8"),
);
assert.deepEqual(morphs.chains[0].stages[1].effects, [
  {
    target: "trading",
    stat: "tradeSpd",
    per: { per: 1, value: 3, source: "basePoint", term: "cc.bd_a1_a2" },
  },
  { target: "trading", stat: "tradeSpd", value: 25 },
]);

const vendla = JSON.parse(
  await readFile(path.join(skillRoot, "char_494_vendla.json"), "utf8"),
);
const vendlaStage = vendla.chains
  .find((chain) => chain.room === "dormitory")
  ?.stages.find((stage) => stage.name === "芬芳疗养·β");
assert.deepEqual(
  vendlaStage?.effects.find((effect) => effect.moodBelow !== undefined),
  {
    target: "dormitory",
    stat: "moodRecover",
    value: 0.1,
    scope: "room",
    moodBelow: 18,
    stack: "max",
    maxGroup: "dormRec-mood-below",
  },
);

const morgan = JSON.parse(
  await readFile(path.join(skillRoot, "char_154_morgan.json"), "utf8"),
);
const morganStage = morgan.chains
  .find((chain) => chain.room === "dormitory")
  ?.stages.find((stage) => stage.name === "头号陪练");
assert.deepEqual(morganStage?.effects[0], {
  target: "dormitory",
  stat: "moodRecover",
  value: 0.3,
  scope: "room",
  scopeGroup: "cc.g.glasgow",
  stack: "max",
  maxGroup: "dormRec-mood-below",
  condition: { type: "opAtFacility", op: "推进之王", facility: "same" },
});

const sensi = JSON.parse(
  await readFile(path.join(skillRoot, "char_4143_sensi.json"), "utf8"),
);
const sensiStage = sensi.chains
  .find((chain) => chain.room === "dormitory")
  ?.stages.find((stage) => stage.name === "资深料理人");
assert.deepEqual(sensiStage?.effects, [
  {
    target: "dormitory",
    stat: "moodRecover",
    value: 0.15,
    scope: "room",
    targetBonuses: [
      {
        value: 0.15,
        targets: [{ scopeGroup: "cc.tag.dungeon" }],
      },
    ],
    stack: "max",
    maxGroup: "dormRec-room",
  },
]);

const indigo = JSON.parse(
  await readFile(path.join(skillRoot, "char_469_indigo.json"), "utf8"),
);
const indigoStage = indigo.chains
  .find((chain) => chain.room === "dormitory")
  ?.stages.find((stage) => stage.name === "毒剂师之友");
assert.deepEqual(indigoStage?.effects, [
  {
    target: "dormitory",
    stat: "moodRecover",
    value: 0.55,
    scope: "room",
    other: true,
    subjects: "single",
    stack: "max",
    maxGroup: "dormRec-single",
    targetBonuses: [{ value: 0.45, targets: [{ op: "蓝毒" }] }],
  },
]);

const black = JSON.parse(
  await readFile(path.join(skillRoot, "char_340_shwaz.json"), "utf8"),
);
const blackStage = black.chains
  .find((chain) => chain.room === "dormitory")
  ?.stages.find((stage) => stage.name === "沏茶");
assert.equal(blackStage?.effects[0]?.subjects, "single");
assert.equal(blackStage?.effects[0]?.maxGroup, "dormRec-single");

for (const [id, skillName, group] of cases) {
  const file = JSON.parse(
    await readFile(path.join(skillRoot, `${id}.json`), "utf8"),
  );
  assert.equal(file.schemaVersion, 2, `${id} schema version`);
  assert.equal(typeof file.rarity, "number", `${id} rarity`);
  assert.equal(file.terms, undefined, `${id} embedded terms`);
  assert.equal(file.termKeys, undefined, `${id} term keys`);
  assert.equal(typeof termsData.terms[group].name, "string", `${id} term name`);
  assert.equal(
    typeof termsData.terms[group].definition,
    "string",
    `${id} term definition`,
  );
  const stage = file.chains
    .find((chain) => chain.room === "control")
    ?.stages.find((candidate) => candidate.name === skillName);
  const effects = stage?.effects ?? [];
  assert.equal(effects.length, 1, `${id} ${skillName} effect count`);
  assert.deepEqual(effects[0], {
    target: "control",
    stat: "moodRecover",
    scope: "room",
    per: {
      per: 1,
      value: 0.05,
      source: "opGroupInFacility",
      group,
      facility: "same",
    },
  });
}

const chongyue = JSON.parse(
  await readFile(path.join(skillRoot, "char_2024_chyue.json"), "utf8"),
);
const chongyueStage = chongyue.chains
  .filter((chain) => chain.room === "control")
  .flatMap((chain) => chain.stages)
  .find((stage) => stage.name === "孤光共照");
assert.deepEqual(chongyueStage?.effects, [
  {
    target: "any",
    stat: "moodRecover",
    value: 0.05,
    facilities: ["power", "manufacture", "trading", "hire", "meeting"],
    stack: "max",
    maxGroup: "otherFacRec",
  },
  {
    target: "any",
    stat: "moodRecover",
    facilities: ["power", "manufacture", "trading", "hire", "meeting"],
    per: {
      per: 20,
      value: 0.05,
      source: "basePoint",
      term: "cc.bd_b1",
    },
    stack: "max",
    maxGroup: "otherFacRec",
  },
]);

console.log("operator skill generation regression: passed");
