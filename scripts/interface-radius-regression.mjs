import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const server = await createServer({
  server: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
let browser;

try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== "string");
  const baseURL = `http://127.0.0.1:${address.port}`;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  browser = await chromium.launch({
    executablePath,
    channel:
      !executablePath && process.platform === "win32" ? "msedge" : undefined,
  });
  const page = await browser.newPage({ baseURL });
  const slider = page.getByRole("slider", { name: "圆角大小" });

  async function radius(selector) {
    return page
      .locator(selector)
      .first()
      .evaluate((node) => getComputedStyle(node).borderRadius);
  }

  await page.goto("/settings");
  assert.equal(await slider.getAttribute("aria-valuenow"), "0");
  assert.equal(await radius(".settings-panel"), "0px");
  assert.equal(await radius(".ant-select-selector"), "0px");
  const track = await page
    .locator(".settings-radius-row .ant-slider")
    .boundingBox();
  const y = track.y + track.height / 2;
  await page.mouse.move(track.x, y);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width / 2, y, { steps: 8 });
  assert.equal(await slider.getAttribute("aria-valuenow"), "100");
  assert.equal(
    await page.locator(".settings-radius-row output").textContent(),
    "100%",
  );
  assert.equal(await radius(".settings-panel"), "6px");
  assert.equal(await radius(".settings-progression-panel"), "0px");
  await page.mouse.up();
  assert.equal(await radius(".settings-progression-panel"), "6px");
  await page.reload();
  assert.equal(await slider.getAttribute("aria-valuenow"), "100");
  await slider.press("ArrowRight");
  assert.equal(
    await page.locator(".settings-radius-row output").textContent(),
    "101%",
  );
  await slider.press("End");
  assert.equal(await radius(".settings-panel"), "12px");
  await page.reload();
  assert.equal(await slider.getAttribute("aria-valuenow"), "200");
  assert.equal(await radius(".ant-select-selector"), "12px");
  assert.equal(await radius(".ant-radio-button-wrapper"), "12px 0px 0px 12px");

  await page.goto("/simulator");
  await page.getByRole("button", { name: "新建排班表" }).first().click();
  const queueFields = [
    ".simulator-queue-entry-title",
    ".simulator-queue-duration",
    ".simulator-queue-description",
  ];
  await page.locator("input.simulator-queue-description").fill("测试描述");
  for (const selector of queueFields) {
    assert.equal(await radius(selector), "8px");
  }
  await page.getByRole("checkbox", { name: "编辑队列" }).uncheck();
  for (const selector of queueFields) {
    assert.equal(
      await radius(`.simulator-queue-info-readonly ${selector}`),
      "8px",
    );
  }
  await page.getByRole("checkbox", { name: "编辑队列" }).check();
  await page.getByRole("checkbox", { name: "定时换班" }).check();
  assert.deepEqual(
    await page
      .locator(".simulator-queue-period-input")
      .evaluateAll((inputs) =>
        inputs.map((input) => getComputedStyle(input).borderRadius),
      ),
    ["8px", "8px"],
  );

  await page.goto("/operator-skills");
  assert.equal(await radius(".operator-card"), "12px");
  await page.getByRole("checkbox", { name: "展开已被替换的技能" }).check();
  assert.equal(await radius(".operator-skill-row--replaced"), "8px");
  await page.goto("/toolbox/skill");
  assert.equal(await radius(".skill-generator-panel"), "12px");
  await page.locator(".skill-preview-stage .operator-card").first().waitFor();
  await page.getByPlaceholder("每行输入一名干员").fill("伊芙利特");
  for (const parent of [
    ".skill-preview-stage",
    ".skill-generator-render-source",
  ]) {
    assert.equal(await radius(`${parent} .operator-card`), "0px");
    assert.equal(
      await radius(`${parent} .operator-skill-row--replaced`),
      "0px",
    );
  }

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/settings");
  await page.getByRole("button", { name: "恢复默认圆角大小" }).click();
  assert.equal(await slider.getAttribute("aria-valuenow"), "0");
  await page.reload();
  assert.equal(await radius(".settings-panel"), "0px");
  await page.getByRole("button", { name: "打开导航菜单" }).click();
  assert.equal(
    await radius(".app-menu--drawer .ant-menu-item-selected"),
    "0px",
  );
  console.log("Interface radius regression passed");
} finally {
  await browser?.close();
  await server.close();
}
