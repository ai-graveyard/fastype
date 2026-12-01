import { expect, test } from "@playwright/test";

test("编辑、切换双平台并自动恢复草稿", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("tab", { name: /Editor|编辑器/ })).toBeVisible();
  const editor = page.locator(".cm-content").first();
  await expect(editor).toBeVisible();
  await editor.fill("# Browser smoke\n\nCross-browser draft.");

  await page.getByRole("tab", { name: /Xiaohongshu|小红书/ }).click();
  await expect(page.getByRole("tab", { name: /Publishing text|发布文案/ })).toBeVisible();

  await page.getByRole("tab", { name: /WeChat|公众号/ }).click();
  await expect(page.getByRole("button", { name: /^Copy$|^复制$/ })).toBeVisible();

  await page.waitForTimeout(3_200);
  await page.reload();

  await expect(page.locator(".cm-content").first()).toContainText("Browser smoke");
});

test("两个标签页看到对方的草稿后能轮流续写，刷新保留最后一段", async ({ page, context }) => {
  await page.goto("/");
  const first = page.getByRole("textbox", { name: /编辑区|Editor/ }).first();
  const other = await context.newPage();
  await other.goto("/");
  const second = other.getByRole("textbox", { name: /编辑区|Editor/ }).first();
  await expect(second).toBeVisible();
  await first.fill("甲页首稿");
  await expect(second).toContainText("甲页首稿", { timeout: 10_000 });
  await second.fill("甲页首稿，乙页续写");
  await expect(first).toContainText("乙页续写", { timeout: 10_000 });
  await first.fill("甲页首稿，乙页续写，甲页定稿");
  await expect(second).toContainText("甲页定稿", { timeout: 10_000 });
  await other.reload();
  await expect(second).toContainText("甲页首稿，乙页续写，甲页定稿");
});
