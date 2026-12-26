import assert from "node:assert/strict";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { preview } from "vite";

const temporary = resolve(tmpdir());
const root = await mkdtemp(join(temporary, "riic-todo-"));
const file = join(root, ".local", "review-todo.json");
const config = {
  root,
  configFile: resolve("vite.config.ts"),
  build: { outDir: resolve("dist") },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
};
let server;
let browser;

try {
  await mkdir(join(root, "docs"));
  await copyFile(
    "docs/review-todo.json",
    join(root, "docs", "review-todo.json"),
  );
  server = await preview(config);
  const url = server.resolvedUrls.local[0];
  const response = await fetch(url + "api/review-todo");
  const { catalog, progress } = await response.json();
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(
    catalog.issues.map((group) => group.items.length),
    [25, 9, 10],
  );
  assert.equal(catalog.checks[0].items.length, 7);
  const items = [...catalog.issues, ...catalog.checks].flatMap(
    (group) => group.items,
  );
  assert.equal(items.length, new Set(items.map((task) => task.id)).size);
  assert.deepEqual(progress, {});
  const origin = new URL(url).origin;
  for (const [source, id, status, expected] of [
    ["https://example.org", "F01", "done", 403],
    [origin, "UNKNOWN", "done", 400],
    [origin, "F01", "unknown", 400],
  ]) {
    const rejected = await fetch(url + "api/review-todo", {
      method: "PATCH",
      headers: { Origin: source, "Content-Type": "application/json" },
      body: JSON.stringify({ id, previous: "pending", status }),
    });
    assert.equal(rejected.status, expected);
  }

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  browser = await chromium.launch({
    executablePath,
    channel:
      !executablePath && process.platform === "win32" ? "msedge" : undefined,
  });
  const page = await browser.newPage();
  const other = await browser.newPage();
  await Promise.all([page.goto(url + "todo"), other.goto(url + "todo")]);
  await other.getByLabel("F01 跳过").waitFor();
  assert.doesNotMatch(
    await other.locator(".app-sider").innerText(),
    /代码检查清单/,
  );
  await page.locator(".area-filter .ant-select-selector").click();
  await page
    .locator(".ant-select-item-option")
    .filter({ hasText: "备份与存储" })
    .click();
  assert.deepEqual(await page.locator(".task-id").allTextContents(), [
    "F01",
    "F02",
    "F03",
  ]);
  await page.locator(".priority-filter .ant-select-selector").click();
  await page
    .locator(".ant-select-item-option")
    .filter({ hasText: "低优先级" })
    .click();
  await page.getByText("没有符合条件的项目").waitFor();
  await page.getByLabel("重置筛选").click();
  assert.equal(await page.locator(".task-id").count(), 44);
  const storageBefore = await page.context().storageState();
  await page.getByLabel("F01 标记完成").click();
  await page.locator('[data-task-id="F01"]').waitFor({ state: "hidden" });
  await page.getByLabel("F02 跳过").click();
  await page.locator('[data-task-id="F02"]').waitFor({ state: "hidden" });
  assert.deepEqual(await page.context().storageState(), storageBefore);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  await page.getByText(/已跳过 1/).waitFor();
  await other.getByLabel("F01 跳过").click();
  await other.getByText(/F01 已在其他页面更新/).waitFor();
  await other.getByText("验证跟进", { exact: true }).click();
  await other.getByLabel("T01 标记完成").click();
  await other.locator('[data-task-id="T01"]').waitFor({ state: "hidden" });
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), {
    F01: "done",
    F02: "skipped",
    T01: "done",
  });
  await page.context().close();
  await other.context().close();
  await server.close();

  server = await preview(config);
  const fresh = await browser.newPage({
    viewport: { width: 320, height: 800 },
  });
  await fresh.goto(server.resolvedUrls.local[0] + "todo");
  await fresh.getByLabel("打开导航菜单").click();
  const drawer = fresh.locator(".app-menu--drawer");
  await drawer.getByText("通用设置").waitFor();
  assert.doesNotMatch(await drawer.innerText(), /代码检查清单/);
  await fresh.keyboard.press("Escape");
  await fresh.getByText(/已跳过 1/).click();
  await fresh.getByLabel("F02 恢复待处理").click();
  await fresh.getByText(/已跳过 0/).waitFor();
  await fresh.getByText(/已完成 1/).click();
  await fresh.getByLabel("F01 取消完成").click();
  await fresh.getByText(/已完成 0/).waitFor();
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), { T01: "done" });
  await fresh.getByRole("button", { name: "查看全部" }).click();
  await fresh.getByLabel("搜索问题").fill("f25");
  assert.deepEqual(await fresh.locator(".task-id").allTextContents(), ["F25"]);
  await fresh.getByLabel("搜索问题").fill("F01");
  await fresh.locator('[data-task-id="F01"] .task-summary').click();
  await fresh.locator(".task-detail").waitFor();
  assert.equal(
    await fresh.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await writeFile(file, "{");
  await fresh.getByLabel("F01 跳过").click();
  await fresh.locator(".load-error").waitFor();
  assert.equal(await readFile(file, "utf8"), "{");
  assert.equal(
    await fresh.locator('[data-task-id="F01"]').getAttribute("data-status"),
    "pending",
  );
  console.log(
    "代码检查清单的本机保存、冲突保护、重启读取、恢复与异常文件保护通过",
  );
} finally {
  await browser?.close();
  await server?.close();
  if (
    dirname(root) === temporary &&
    root.startsWith(join(temporary, "riic-todo-"))
  ) {
    await rm(root, { recursive: true, force: true });
  }
}
