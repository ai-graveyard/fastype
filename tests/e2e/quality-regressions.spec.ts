import { expect, test } from "@playwright/test";

test.describe("编辑器查找与目录", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "fastype:prefs",
        JSON.stringify({ v: 1, data: { locale: "zh", lastView: "markdown" } }),
      );
    });
    await page.goto("/");
  });

  test("查找和替换只显示校对工具，关闭后手动划选可继续编辑", async ({ page }) => {
    const editor = page.getByRole("textbox", { name: "编辑区", exact: true });
    await editor.fill("桥西出发，再到桥西。");
    await editor.press("ControlOrMeta+a");
    const ai = page.getByRole("toolbar", { name: "划词 AI", exact: true });
    await expect(ai).toBeVisible();

    await editor.press("ControlOrMeta+f");
    const search = page.getByPlaceholder("搜索文本", { exact: true });
    await expect(search).toBeFocused();
    await expect(ai).toHaveCount(0);
    await search.fill("桥西");
    await expect(page.getByText("1/2", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "下一个匹配", exact: true }).click();
    await expect(page.getByText("2/2", { exact: true })).toBeVisible();
    await expect(ai).toHaveCount(0);

    await page.getByRole("button", { name: "展开替换", exact: true }).click();
    await page.getByPlaceholder("替换为", { exact: true }).fill("桥头");
    await page.getByRole("button", { name: "替换当前项", exact: true }).click();
    await expect(editor).toHaveText("桥西出发，再到桥头。");
    await expect(ai).toHaveCount(0);
    await page.getByRole("button", { name: "关闭搜索", exact: true }).click();
    await expect(search).toHaveCount(0);
    await expect(ai).toHaveCount(0);

    await editor.press("F3");
    await expect(ai).toHaveCount(0);
    await editor.press("ControlOrMeta+a");
    await expect(ai).toBeVisible();
    await page.keyboard.insertText("已完成校对。");
    await expect(editor).toHaveText("已完成校对。");
  });

  test("键盘从目录跳到第 71 行后立即续写该章节", async ({ page }) => {
    const editor = page.getByRole("textbox", { name: "编辑区", exact: true });
    const sections = Array.from(
      { length: 20 },
      (_, index) => `## 第${index + 1}段路线\n\n第${index + 1}段的说明。\n\n`,
    );
    await editor.fill("# 运河路线\n\n" + sections.join("").trimEnd());
    const outline = page.getByRole("button", { name: "文章目录", exact: true });
    await outline.press("Space");
    const heading = page.getByRole("menuitem", { name: /第18段路线.*71/ });
    await heading.press("Enter");
    await expect(editor).toBeFocused();
    await expect(page.getByText("行 71，列 10", { exact: true })).toBeVisible();
    const marker = editor.locator(".cm-outline-target");
    await expect(marker).toContainText("第18段路线");
    await expect(marker).toBeInViewport();
    await page.keyboard.insertText(" · 编辑完成");
    await expect(editor).toContainText("第18段路线 · 编辑完成");
    await expect(marker).toHaveCount(0);
  });
});
