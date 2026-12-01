import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

const article =
  "# 一次简单的分享\n\n这是开头的一段内容。\n\n## 我的三个发现\n\n先记录，再整理，最后分享。\n\n## 写在最后\n\n把文章交到读者手里。";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("fastype:prefs"))
      localStorage.setItem(
        "fastype:prefs",
        JSON.stringify({ v: 1, data: { locale: "zh", lastView: "xhs" } }),
      );
  });
  await page.goto("/");
});

test("首次进入可编辑预览，粘贴文章、选择源码并刷新保留偏好", async ({ page }) => {
  await expect(page.getByRole("button", { name: "预览", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "粘贴我的内容", exact: true }).click();
  await page.getByRole("textbox", { name: "粘贴我的内容", exact: true }).fill(article);
  await page.getByRole("button", { name: "使用这篇内容", exact: true }).click();
  await expect(page.locator(".cm-content").first()).toContainText("一次简单的分享");
  await page.getByRole("button", { name: "文本", exact: true }).click();
  await expect(page.locator(".cm-lineNumbers")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .toBe(article);
  await page.reload();
  await expect(page.getByRole("button", { name: "文本", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".cm-content").first()).toContainText("一次简单的分享");
});

test("富文本粘贴保留结构且一次撤销可以恢复", async ({ page }) => {
  const editor = page.locator(".cm-content").first();
  await editor.fill("");
  await editor.evaluate((element) => {
    const html =
      '<h2>旅行清单</h2><p>带上<strong>相机</strong>和<a href="https://example.com">地图</a></p><ul><li>早点出发</li></ul>';
    // Firefox strips the payload from constructed ClipboardEvents. Supply the same inert fixture in every engine.
    const event = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "clipboardData", {
      value: {
        getData: (type: string) =>
          type === "text/html" ? html : "旅行清单 带上相机和地图 早点出发",
        items: [],
        types: ["text/html", "text/plain"],
      },
    });
    element.dispatchEvent(event);
  });
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .toContain("**相机**");
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(editor).not.toContainText("旅行清单");
});

test("手动分页刷新后仍生效，模板不会修改正文", async ({ page }, testInfo) => {
  await page.locator(".cm-content").first().fill(article);
  await page.getByRole("button", { name: "分页调整", exact: true }).click();
  await page.getByRole("checkbox", { name: "从这里另起一页 · 我的三个发现", exact: true }).check();
  await page.getByRole("button", { name: "返回检查排版", exact: true }).click();
  const cards = page.locator('[data-testid="xhs-export-pages"] > .ft-xhs-card');
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(1)).toContainText("我的三个发现");
  await expect(cards.nth(0)).not.toContainText("我的三个发现");
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .toBe(article);
  await page.reload();
  await expect(cards).toHaveCount(2);
  await page.getByRole("button", { name: "场景模板", exact: true }).click();
  await page.getByRole("button", { name: "知识科普", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .toBe(article);
  await expect(cards).toHaveCount(3);
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("workbench.png"), fullPage: true });
});

test("历史列表用文章标题区分同名版本，刷新后仍可恢复旧稿", async ({ page }) => {
  const editor = page.locator(".cm-content").first();
  await editor.fill(article);
  await page.getByRole("button", { name: "历史版本", exact: true }).click();
  await page.getByRole("button", { name: "保存当前版本", exact: true }).click();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await editor.fill("# 修改后的新版本\n\n这一段也要保留。");
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .toContain("修改后的新版本");
  await page.reload();
  await page.getByRole("button", { name: "历史版本", exact: true }).click();
  await page.getByRole("button", { name: /^查看版本 一次简单的分享/ }).click();
  await expect(page.getByLabel("版本内容")).toContainText("一次简单的分享");
  await page.getByRole("button", { name: "恢复此版本", exact: true }).click();
  await expect(editor).toContainText("一次简单的分享");
  await page.getByRole("button", { name: "历史版本", exact: true }).click();
  const oldVersion = page.getByRole("button", { name: /^查看版本 一次简单的分享/ });
  const newVersion = page.getByRole("button", { name: /^查看版本 修改后的新版本/ });
  await expect(oldVersion).toBeVisible();
  await expect(newVersion).toBeVisible();
  await newVersion.click();
  await expect(page.getByLabel("版本内容")).toContainText("修改后的新版本");
});

test("小红书发布包包含真实 PNG 与标题正文文件", async ({ page }, testInfo) => {
  await page.locator(".cm-content").first().fill(article);
  await expect(page.getByTestId("xhs-export-pages")).toContainText("一次简单的分享");
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await page.getByRole("textbox", { name: "标题", exact: true }).fill("分享标题");
  await page.getByRole("textbox", { name: "正文", exact: true }).fill("发布正文");
  await page.screenshot({ path: testInfo.outputPath("publish.png"), fullPage: true });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载图片与文案发布包", exact: true }).click();
  const file = await download;
  const archive = await JSZip.loadAsync(await readFile((await file.path())!));
  const names = Object.keys(archive.files);
  expect(names.some((name) => name.endsWith("-title.txt"))).toBe(true);
  expect(
    await archive.file(names.find((name) => name.endsWith("-body.txt"))!)!.async("string"),
  ).toBe("发布正文");
  const png = await archive.file(names.find((name) => name.endsWith(".png"))!)!.async("uint8array");
  expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(new DataView(png.buffer, png.byteOffset).getUint32(16)).toBe(1080);
});

test("缺图导出先暂停，可取消并用本地图片替换", async ({ page }) => {
  await page.route("**/unavailable-image.png", (route) => route.abort());
  await page
    .locator(".cm-content")
    .first()
    .fill("# 缺图测试\n\n![测试图片](https://example.com/unavailable-image.png)");
  await expect(page.getByTestId("xhs-export-pages")).toContainText("缺图测试");
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await page.getByRole("button", { name: "下载图片与文案发布包", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "导出图片需要处理", exact: true })).toBeVisible();
  expect(downloads).toBe(0);
  await page
    .getByRole("dialog", { name: "导出图片需要处理", exact: true })
    .getByRole("button", { name: "取消", exact: true })
    .click();
  expect(downloads).toBe(0);
  await page.getByRole("button", { name: "下载图片与文案发布包", exact: true }).click();
  await expect(page.getByLabel("替换成本地图片", { exact: true })).toHaveCount(1);
  await page.getByLabel("替换成本地图片", { exact: true }).setInputFiles("public/fastype-logo.png");
  await expect(
    page.getByRole("dialog", { name: "导出图片需要处理", exact: true }),
  ).not.toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("fastype:draft") ?? "null")?.data?.content,
      ),
    )
    .not.toContain("https://example.com/unavailable-image.png");
});

test("窄屏可以粘贴文章并进入发布流程", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "粘贴我的内容", exact: true }).click();
  await page.getByRole("textbox", { name: "粘贴我的内容", exact: true }).fill(article);
  await page.getByRole("button", { name: "使用这篇内容", exact: true }).click();
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "准备发布", exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "下载图片与文案发布包", exact: true }),
  ).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("公众号模板与发布包复用预览配置", async ({ page }, testInfo) => {
  await page.locator(".cm-content").first().fill(article);
  await page.getByRole("tab", { name: "公众号", exact: true }).click();
  await page.getByRole("button", { name: "场景模板", exact: true }).click();
  await page.getByRole("button", { name: "知识科普", exact: true }).click();
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await expect(page.getByRole("button", { name: "复制公众号正文", exact: true })).toBeVisible();
  await page.getByText("公众号封面与发布包", { exact: true }).click();
  await expect(page.getByRole("button", { name: "下载发布包", exact: true })).toBeVisible();
  const assets = page.getByTestId("wechat-publish-assets");
  await expect(assets.getByRole("heading", { name: "公众号封面", exact: true })).toHaveCount(0);
  const covers = assets.locator("article");
  await expect(covers).toHaveCount(2);
  const wideBounds = (await covers.nth(0).boundingBox())!;
  const squareBounds = (await covers.nth(1).boundingBox())!;
  expect(squareBounds.x).toBeGreaterThan(wideBounds.x);
  expect(squareBounds.y).toBeCloseTo(wideBounds.y, 0);
  await page.screenshot({ path: testInfo.outputPath("wechat-publish.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = page.getByRole("dialog", { name: "准备发布", exact: true });
  await expect.poll(() => dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const mobileWide = (await covers.nth(0).boundingBox())!;
  const mobileSquare = (await covers.nth(1).boundingBox())!;
  expect(mobileSquare.x).toBeCloseTo(mobileWide.x, 0);
  expect(mobileSquare.y).toBeGreaterThan(mobileWide.y);
  await page.screenshot({ path: testInfo.outputPath("wechat-publish-mobile.png"), fullPage: true });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "下载发布包", exact: true }).click();
  const archive = await JSZip.loadAsync(await readFile((await (await download).path())!));
  const names = Object.keys(archive.files);
  const html = await archive.file(names.find((name) => name.endsWith(".html"))!)!.async("string");
  expect(html).toContain("一次简单的分享");
  expect(html).toContain("我的三个发现");
  const dimensions = await Promise.all(
    names
      .filter((name) => name.endsWith(".png"))
      .map(async (name) => {
        const png = await archive.file(name)!.async("uint8array");
        const view = new DataView(png.buffer, png.byteOffset);
        return [view.getUint32(16), view.getUint32(20)];
      }),
  );
  expect(dimensions).toEqual(
    expect.arrayContaining([
      [900, 383],
      [500, 500],
    ]),
  );
});

test("修订图片正文后，在两个发布入口核对文案，刷新保留选择", async ({ page }) => {
  const editor = page.locator(".cm-content").first();
  await editor.fill("# 初稿标题\n\n旧的说明。");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await tab("发布文案").click();
  await page.getByRole("textbox", { name: "标题", exact: true }).fill("手写发布标题");
  await button("自动填充").click();
  const tag = page.getByRole("textbox", { name: "标签", exact: true });
  await tag.fill("周末");
  await page.getByRole("textbox", { name: "标题", exact: true }).click();
  await expect(button("#周末")).toBeVisible();
  await tab("图片正文").click();
  await editor.fill("# 修订标题\n\n补充：请带水。");
  await button("准备发布").click();
  await expect(page.getByRole("textbox", { name: "正文", exact: true })).toHaveValue("旧的说明。");
  await button("保留当前标题").click();
  await button("关闭").click();
  await expect(page.getByRole("status", { name: "已保存", exact: true })).toBeVisible({
    timeout: 10000,
  });
  await page.reload();
  await tab("发布文案").click();
  await expect(button("保留当前标题")).toHaveCount(0);
  await button("更新发布正文").click();
  await expect(page.getByRole("textbox", { name: "正文", exact: true })).toHaveValue(
    "补充：请带水。",
  );
  await expect(page.getByRole("textbox", { name: "标题", exact: true })).toHaveValue(
    "手写发布标题",
  );
  await expect(button("#周末")).toBeVisible();
});

test("已有发布文案的旧稿第一次修订时可以核对，整篇换稿后不会沿用提醒", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const replaceArticle = async (value: string) => {
    await button("粘贴我的内容").click();
    await page.getByRole("textbox", { name: "粘贴我的内容", exact: true }).fill(value);
    await button("使用这篇内容").click();
  };
  await replaceArticle(
    "---\nxhs:\n  title: 手写标题\n  content: 手写导读\n---\n# 旧稿\n\n旧说明。",
  );
  await page.locator(".cm-content").first().fill("# 旧稿\n\n新说明。");
  await button("准备发布").click();
  await expect(button("更新发布正文")).toBeVisible();
  await expect(button("更新发布标题")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "正文", exact: true })).toHaveValue("手写导读");
  await button("关闭").click();
  await replaceArticle("# 新文章\n\n另起一篇。");
  await button("准备发布").click();
  await expect(button("更新发布正文")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "正文", exact: true })).toHaveValue("");
});

test("公众号两个尺寸默认跟随文章标题，主动关闭后可导出无字封面", async ({ page }) => {
  await page.locator(".cm-content").first().fill("# 运河散步手记\n\n从桥西出发。");
  await page.getByRole("tab", { name: "公众号", exact: true }).click();
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await page.getByText("公众号封面与发布包", { exact: true }).click();
  const assets = page.getByTestId("wechat-publish-assets");
  const titles = assets.locator("[data-wechat-cover-artwork] h2");
  await expect(titles).toHaveText(Array(4).fill("运河散步手记"));
  await assets.getByRole("switch", { name: "自动使用文章标题" }).click();
  await expect(titles).toHaveText(["", "", "", ""]);
  await page.reload();
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  await page.getByText("公众号封面与发布包", { exact: true }).click();
  await expect(titles).toHaveText(["", "", "", ""]);
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
]) {
  test(`${viewport.width}px 发布文案填写到最后的标签时，复制、下载和关闭仍在屏内`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        configurable: true,
        value: async (value: string) => {
          sessionStorage.setItem("test-clipboard", value);
        },
      });
    });
    await page.getByRole("button", { name: "粘贴我的内容", exact: true }).click();
    await page.getByRole("textbox", { name: "粘贴我的内容", exact: true }).fill(article);
    await page.getByRole("button", { name: "使用这篇内容", exact: true }).click();
    await page.getByRole("button", { name: "准备发布", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "准备发布", exact: true });
    const title = dialog.getByRole("textbox", { name: "标题", exact: true });
    await expect(title).toBeInViewport();
    await title.fill("散步攻略");
    await dialog.getByRole("textbox", { name: "正文", exact: true }).fill("从桥西出发。");
    const tag = dialog.getByRole("textbox", { name: "标签", exact: true });
    await tag.scrollIntoViewIfNeeded();
    await tag.fill("运河");
    await expect(tag).toBeInViewport();
    const copy = dialog.getByRole("button", { name: "复制正文与标签", exact: true });
    const downloadButton = dialog.getByRole("button", {
      name: "下载图片与文案发布包",
      exact: true,
    });
    const close = dialog.getByRole("button", { name: "关闭", exact: true });
    for (const control of [copy, downloadButton, close]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }

    await copy.click();
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("test-clipboard")))
      .toBe("从桥西出发。\n\n#运河");

    await tag.fill("周末");
    const download = page.waitForEvent("download");
    await downloadButton.click();
    const zip = await JSZip.loadAsync(await readFile((await (await download).path())!));
    const bodyFile = Object.keys(zip.files).find((name) => name.endsWith("-body.txt"))!;
    expect(await zip.file(bodyFile)!.async("string")).toBe("从桥西出发。\n\n#运河 #周末");
    await close.click();
    await expect(dialog).toHaveCount(0);
  });
}

test("模拟手机输入法缩小可视区域时，最后的标签与发布操作同时可见", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "准备发布", exact: true });
  const tag = dialog.getByRole("textbox", { name: "标签", exact: true });
  await tag.scrollIntoViewIfNeeded();
  await tag.focus();
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperties(viewport, {
      height: { configurable: true, value: 330 },
      offsetTop: { configurable: true, value: 48 },
    });
    viewport.dispatchEvent(new Event("resize"));
  });
  const footer = dialog.locator("footer");
  await expect
    .poll(() => dialog.evaluate((element) => element.getBoundingClientRect().top))
    .toBeGreaterThanOrEqual(48);
  await expect
    .poll(() => footer.evaluate((element) => element.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(378);
  const area = dialog.locator("[data-publish-scroll]");
  await expect
    .poll(async () => {
      const [field, scroll] = await Promise.all([tag.boundingBox(), area.boundingBox()]);
      return Boolean(
        field &&
        scroll &&
        field.y >= scroll.y &&
        field.y + field.height <= scroll.y + scroll.height,
      );
    })
    .toBe(true);
});

test("小红书发布说明标题超限字数和未加入的标签，复制保留完整标题", async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, "writeText", {
      configurable: true,
      value: async (value: string) => {
        sessionStorage.setItem("test-clipboard", value);
      },
    });
  });
  await page.getByRole("button", { name: "准备发布", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "准备发布", exact: true });
  const title = dialog.getByRole("textbox", { name: "标题", exact: true });
  const overLimit = "字".repeat(24);
  await title.fill(overLimit);
  await expect(title).toHaveAccessibleDescription("发布标题超出 4 字。");
  await expect(dialog.getByRole("status")).toContainText("发布标题超出 4 字。");
  await dialog.getByRole("button", { name: "复制标题", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("test-clipboard")))
    .toBe(overLimit);
  await expect(
    page.locator("[data-sonner-toast]").filter({ hasText: "已复制小红书标题" }),
  ).toContainText("发布标题超出 4 字。");

  const tag = dialog.getByRole("textbox", { name: "标签", exact: true });
  const firstTen = Array.from({ length: 10 }, (_, index) => `标签${index + 1}`);
  await tag.fill([...firstTen, "摄影", "标签1", "摄影", "散步"].join(" "));
  await title.click();
  await expect(tag).toHaveValue("摄影 散步");
  await expect(tag).toHaveAccessibleDescription(/未添加：#摄影 #散步/);
  await expect(dialog.getByRole("button", { name: "#标签10", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "#摄影", exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "#标签1", exact: true }).click();
  await tag.press("Enter");
  await expect(dialog.getByRole("button", { name: "#摄影", exact: true })).toBeVisible();
  await expect(tag).toHaveValue("散步");
  await expect(tag).toHaveAccessibleDescription(/未添加：#散步/);
  await title.fill("字".repeat(20));
  await expect(title).toHaveAttribute("aria-invalid", "false");
  await expect(dialog.getByRole("status")).not.toContainText("发布标题超出");
});
