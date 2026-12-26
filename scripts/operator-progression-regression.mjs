import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const packageModule = await import(
  pathToFileURL(
    path.join(projectRoot, "packages", "riic-efficiency", "dist", "index.js"),
  ).href
);

{
  const { parseOperatorProgressionImport } = packageModule;
  const amiya = {
    id: "char_002_amiya",
    name: "阿米娅",
    elite: 2,
    level: 80,
    own: true,
  };
  const guard = {
    id: "char_1001_amiya2",
    name: "阿米娅（近卫）",
    elite: 0,
    level: 0,
    own: false,
  };
  const medic = { ...guard, id: "char_1037_amiya3", name: "阿米娅（医疗）" };
  const aliases = { [guard.id]: amiya.id, [medic.id]: amiya.id };

  function checkForms(forms, elite, level, owned = true) {
    for (const entries of [forms, forms.toReversed()]) {
      assert.deepEqual(parseOperatorProgressionImport(entries, aliases), [
        { id: amiya.id, name: amiya.name, elite, level, owned },
      ]);
    }
  }

  checkForms([amiya, guard, medic], 2, 80);
  checkForms(
    [
      { ...amiya, own: false },
      { ...guard, own: true, elite: 1, level: 70, rarity: 0 },
      { ...medic, own: true, elite: 2, level: 1 },
    ],
    2,
    1,
  );
  checkForms(
    [
      { ...amiya, level: 20 },
      { ...guard, own: true, elite: 2, level: 60 },
      { ...medic, own: true, elite: 2, level: 40 },
    ],
    2,
    60,
  );
  checkForms(
    [{ ...amiya, elite: 0, level: 0, own: false }, guard, medic],
    0,
    1,
    false,
  );
  const ownedMedic = { ...medic, own: true, elite: 2, level: 50 };
  assert.deepEqual(
    parseOperatorProgressionImport([guard, ownedMedic], aliases),
    [{ id: amiya.id, name: medic.name, elite: 2, level: 50, owned: true }],
  );
  assert.throws(
    () => parseOperatorProgressionImport([amiya, amiya], aliases),
    /重复干员 ID/,
  );
  assert.throws(
    () =>
      parseOperatorProgressionImport([amiya, { ...guard, level: 91 }], aliases),
    /无效干员记录/,
  );
}

{
  const { resolveOperatorProgression } = packageModule;
  const skillFile = {
    id: "test_operator",
    name: "测试干员",
    chains: [
      {
        slot: 0,
        room: "trading",
        stages: [
          { unlock: { type: "elite", value: 2 }, name: "精英2", effects: [] },
          { unlock: { type: "level", value: 30 }, name: "30级", effects: [] },
        ],
      },
    ],
  };

  function profile(elite, level) {
    const entry = {
      id: "test_operator",
      name: "测试干员",
      elite,
      level,
      owned: true,
      rarity: 6,
    };
    return {
      id: "profile",
      name: "测试档案",
      entries: { test_operator: entry },
      importedEntries: { test_operator: { ...entry } },
      createdAt: "",
      updatedAt: "",
    };
  }

  function resolve(options = {}) {
    return resolveOperatorProgression({
      operatorId: "test_operator",
      facility: "trading",
      operatorSkillFile: skillFile,
      maxEliteLevel: 2,
      treatSkillsAsUnlocked: true,
      ...options,
    });
  }

  assert.equal(
    resolve({
      profile: profile(2, 1),
      manualElite: 1,
      manualLevel: 90,
    }).upgraded,
    false,
  );
  assert.equal(
    resolve({
      profile: profile(2, 1),
      manualLevel: 90,
    }).upgraded,
    true,
  );
  assert.equal(
    resolve({
      profile: profile(1, 90),
      manualElite: 2,
      manualLevel: 1,
    }).upgraded,
    true,
  );
  assert.equal(
    resolve({
      profile: profile(1, 30),
      manualElite: 1,
      manualLevel: 30,
    }).upgraded,
    false,
  );
  assert.equal(
    resolve({
      profile: profile(1, 30),
      manualElite: 1,
      manualLevel: 31,
    }).upgraded,
    true,
  );
  assert.equal(resolve({ profile: profile(1, 80) }).upgraded, true);
  assert.equal(resolve({ manualElite: 1, manualLevel: 1 }).upgraded, true);

  const {
    fixedProgressionNodes,
    maximumProgressionForFacility,
    minimumProgressionForNodes,
    progressionEntryFromUnknown,
    progressionNodesForFacility,
  } = packageModule;

  assert.deepEqual(
    fixedProgressionNodes(6).map((node) => node.label),
    ["精0", "精1", "精2"],
  );
  assert.deepEqual(
    fixedProgressionNodes(3).map((node) => node.label),
    ["精0", "精1"],
  );
  assert.deepEqual(
    fixedProgressionNodes(2).map((node) => node.label),
    ["1级", "30级"],
  );
  assert.deepEqual(
    progressionNodesForFacility(skillFile, "trading", 6).map(
      (node) => node.label,
    ),
    ["精0", "精2", "30级"],
  );

  assert.deepEqual(minimumProgressionForNodes([]), { elite: 0, level: 1 });
  assert.deepEqual(maximumProgressionForFacility(skillFile, "processing"), {
    elite: 0,
    level: 1,
  });
  assert.equal(
    resolve({ facility: "manufacture", treatSkillsAsUnlocked: false }).level,
    1,
  );
  assert.equal(
    resolve({ manualLevel: 0, treatSkillsAsUnlocked: false }).level,
    1,
  );
  assert.equal(
    progressionEntryFromUnknown({
      id: "test_operator",
      name: "测试干员",
      elite: 0,
      level: 0,
      own: true,
      rarity: 6,
    }).level,
    1,
  );
  console.log("operator progression regression: passed");
}
