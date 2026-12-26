import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileStyle } from "@vue/compiler-sfc";
import { createServer } from "vite";
import { createSSRApp, h } from "vue";
import { renderToString } from "@vue/server-renderer";
import Antd from "ant-design-vue";

const vite = await createServer({
  root: process.cwd(),
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
  logLevel: "error",
});

try {
  const { getProfessionIconUrl } = await vite.ssrLoadModule(
    "/src/utils/operatorAvatarAssets.ts",
  );
  for (const [id, name] of Object.entries({
    PIONEER: "先锋",
    WARRIOR: "近卫",
    SNIPER: "狙击",
    CASTER: "术师",
    MEDIC: "医疗",
    TANK: "重装",
    SUPPORT: "辅助",
    SPECIAL: "特种",
  })) {
    const url = getProfessionIconUrl(id);
    assert.equal(url, getProfessionIconUrl(name));
    const fileName = `图标_职业_${name}.png`;
    assert.ok(url.endsWith(`/profession_icon/${encodeURIComponent(fileName)}`));
    const icon = readFileSync(`public/assets/raw/profession_icon/${fileName}`);
    assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  assert.equal(getProfessionIconUrl("unknown"), undefined);

  const { default: OperatorAvatarDisplay } = await vite.ssrLoadModule(
    "/src/components/OperatorAvatarDisplay.vue",
  );
  const operator = {
    id: "char_103_angel",
    name: "能天使",
    avatars: { elite0: "char_103_angel.png", elite1: "", elite2: "" },
    profession: "SNIPER",
    branch: "速射手",
    rarity: 6,
  };
  const operatorAvatar = createSSRApp({
    render: () =>
      h(OperatorAvatarDisplay, {
        eliteLevel: 0,
        operator,
        specialLabel: "能天",
      }),
  });
  operatorAvatar.use(Antd);
  const operatorHtml = await renderToString(operatorAvatar);
  assert.match(operatorHtml, /operator-avatar-base/);
  assert.doesNotMatch(operatorHtml, /operator-avatar-special-label/);
  assert.doesNotMatch(operatorHtml, /operator-avatar-branch/);

  const branchAvatar = createSSRApp(OperatorAvatarDisplay, {
    eliteLevel: 0,
    operator,
    plain: true,
    showBranch: true,
    showProfession: false,
  });
  branchAvatar.use(Antd);
  const branchHtml = await renderToString(branchAvatar);
  assert.match(branchHtml, /operator-avatar-branch/);
  assert.match(branchHtml, /速射手/);
  assert.doesNotMatch(branchHtml, /operator-avatar-badge--profession/);

  const { default: OperatorSkillCard } = await vite.ssrLoadModule(
    "/src/components/OperatorSkillCard.vue",
  );
  const affiliation = { key: "cc.g.angel", name: "能天使" };
  const card = createSSRApp(OperatorSkillCard, {
    operator: {
      ...operator,
      termReferences: [affiliation],
      skills: ["精0", "精1", "精2", "30级"].map((unlockCondition, index) => ({
        slot: String(index),
        unlockCondition,
        name: `技能${index}`,
        facility: "贸易站",
        replacement: index === 0 ? "被「技能1」替换" : "",
        description: "订单获取效率提升",
        termReferences: [affiliation],
      })),
    },
    terms: {
      [affiliation.key]: {
        ...affiliation,
        definition: "包含以下干员\n能天使、德克萨斯",
      },
    },
    richTextStyles: {},
    showSkillTermDefinitions: true,
  });
  card.use(Antd);
  const cardHtml = await renderToString(card);
  assert.match(cardHtml, /operator-avatar-branch/);
  assert.match(cardHtml, /operator-skill-row--replaced/);
  assert.doesNotMatch(cardHtml, /ant-tag|被替换|贸易站|精0|技能术语/);
  assert.ok(!cardHtml.replace(/<[^>]*>/g, "").includes(operator.id));
  assert.match(cardHtml, /所属术语/);
  assert.match(cardHtml, /包含以下干员\s+能天使、德克萨斯/);
  assert.deepEqual(
    [
      ...cardHtml.matchAll(
        /class="operator-skill-unlock"[^>]*>(.*?)<\/span>/gs,
      ),
    ].map(([, text]) => text.replace(/<[^>]*>/g, "").trim()),
    ["—", "精1", "精2", "30级"],
  );

  const specialAvatar = createSSRApp({
    render: () =>
      h(OperatorAvatarDisplay, {
        eliteLevel: 0,
        specialLabel: "能天",
      }),
  });
  specialAvatar.use(Antd);
  const specialHtml = await renderToString(specialAvatar);
  assert.match(
    specialHtml,
    /class="operator-avatar-special-label"[^>]*>\s*\?\s*<\/span>/,
  );
  assert.doesNotMatch(specialHtml, /operator-avatar-base/);

  const operatorAvatarStyles = compileStyle({
    source: readFileSync(
      new URL(
        "../../src/components/styles/operator-avatar.css",
        import.meta.url,
      ),
      "utf8",
    ),
    filename: "OperatorAvatarDisplay.vue",
    id: "data-v-operator-avatar-regression",
    scoped: true,
  }).code;
  const plainNameRule = operatorAvatarStyles.match(
    /\.operator-avatar-display--plain \.operator-avatar-display-name\[data-v-operator-avatar-regression\]\s*\{([^}]*)\}/,
  );
  assert.ok(plainNameRule);
  assert.match(plainNameRule[1], /display:\s*block/);
  assert.match(plainNameRule[1], /text-align:\s*center/);
  console.log("operator avatar regression: passed");
} finally {
  await vite.close();
}
