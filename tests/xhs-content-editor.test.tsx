import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import { PrefsProvider } from "@/components/providers/prefs-provider";
import { XhsContentEditor } from "@/components/workbench/xhs-content-editor";
import type { XhsMetadata } from "@/lib/markdown/xhs-frontmatter";

function Harness({
  title = "",
  content = "",
  tags = [],
  sourceBody = "",
}: {
  title?: string;
  content?: string;
  tags?: string[];
  sourceBody?: string;
}) {
  const [metadata, setMetadata] = React.useState<XhsMetadata>({
    title,
    content,
    tags,
  });

  const [baseline, setBaseline] = React.useState<Pick<XhsMetadata, "title" | "content">>();
  return (
    <PrefsProvider>
      <XhsContentEditor
        sourceBody={sourceBody}
        metadata={metadata}
        xhsCopySource={baseline}
        onMetadataChange={(patch, source) => {
          setMetadata((current) => ({ ...current, ...patch }));
          setBaseline((last) => ({
            title: patch.title === undefined && last ? last.title : source.title,
            content: patch.content === undefined && last ? last.content : source.content,
          }));
        }}
      />
    </PrefsProvider>
  );
}

describe("小红书内容编辑器", () => {
  it("直接展示标题、内容正文和标签", () => {
    render(<Harness />);
    expect(screen.getByRole("textbox", { name: /Title|标题/ })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Text body|正文/ })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Tags|标签/ })).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("编辑标题、正文并增删标签", () => {
    render(<Harness />);

    fireEvent.change(screen.getByRole("textbox", { name: /Title|标题/ }), {
      target: { value: "内容标题" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Text body|正文/ }), {
      target: { value: "发布正文" },
    });

    const tagInput = screen.getByRole("textbox", { name: /Tags|标签/ });
    fireEvent.change(tagInput, { target: { value: "AI" } });
    fireEvent.keyDown(tagInput, { key: "Enter" });

    expect(screen.getByDisplayValue("内容标题")).toBeTruthy();
    expect(screen.getByDisplayValue("发布正文")).toBeTruthy();
    expect(screen.getByRole("button", { name: /#AI/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /#AI/ }));
    expect(screen.queryByRole("button", { name: /#AI/ })).toBeNull();
  });

  it("以同一口径显示总字数和超限字数，缩短后清除提示", () => {
    const limit = "字".repeat(20);
    render(<Harness title={limit + "🌿🌿🌿"} />);

    const title = screen.getByRole("textbox", { name: /Title|标题/ });
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/23\/20 (chars|字)/)).toBeTruthy();
    const describedBy = title.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy!)?.textContent).toMatch(/超出 3 字|limit by 3/);
    fireEvent.change(title, { target: { value: limit } });
    expect(title.getAttribute("aria-invalid")).toBe("false");
    expect(title.getAttribute("aria-describedby")).toBeNull();
  });

  it("只列出因名额不足跳过的标签，并保留它们供作者重试", () => {
    const tags = Array.from({ length: 9 }, (_, i) => `旧标签${i + 1}`);
    render(<Harness tags={tags} />);
    const input = screen.getByRole("textbox", { name: /Tags|标签/ });
    fireEvent.change(input, { target: { value: "#旧标签1，#露营 摄影 摄影 徒步" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByRole("button", { name: "#露营" })).toBeTruthy();
    expect(input).toHaveProperty("value", "摄影 徒步");
    expect(screen.getByText(/#摄影 #徒步/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "#摄影" })).toBeNull();
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole("button", { name: "#旧标签1" }));
    fireEvent.blur(input);
    expect(screen.queryByRole("button", { name: "#摄影" })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.getByRole("button", { name: "#摄影" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "#徒步" })).toBeNull();
    expect(input).toHaveProperty("value", "徒步");
    expect(screen.queryByText(/#摄影 #徒步/)).toBeNull();
  });

  it("点击自动填充后取一级标题作为标题、正文纯文本作为内容", () => {
    render(<Harness sourceBody={"# 我的标题\n\n第一段。\n\n第二段。"} />);

    fireEvent.click(screen.getByRole("button", { name: /Auto-fill|自动填充/ }));

    const titleInput = screen.getByRole("textbox", {
      name: /Title|标题/,
    }) as HTMLInputElement;
    const contentInput = screen.getByRole("textbox", {
      name: /Text body|正文/,
    }) as HTMLTextAreaElement;

    expect(titleInput.value).toBe("我的标题");
    expect(contentInput.value).not.toContain("我的标题");
    expect(contentInput.value).toContain("第一段。");
    expect(contentInput.value).toContain("第二段。");
  });

  it.each([
    ["手写标题", "   ", "手写标题", "示例正文"],
    ["  ", "手写正文", "示例标题", "手写正文"],
    ["手写标题", "手写正文", "手写标题", "手写正文"],
  ])("只补缺少的发布字段：%s / %s", (title, content, finalTitle, finalContent) => {
    render(
      <Harness
        title={title}
        content={content}
        tags={["保留"]}
        sourceBody={"# 示例标题\n\n示例正文"}
      />,
    );
    const button = screen.getByRole("button", { name: /Auto-fill|自动填充/ });
    fireEvent.click(button);
    expect(screen.getByDisplayValue(finalTitle)).toBeTruthy();
    expect(screen.getByDisplayValue(finalContent)).toBeTruthy();
    expect(screen.getByRole("button", { name: "#保留" })).toBeTruthy();
    expect(button.hasAttribute("disabled")).toBe(true);
  });

  it("发布前可以分别保留手写标题、对比并更新旧正文", () => {
    const props = { title: "手写标题", tags: ["保留"] };
    const view = render(<Harness {...props} sourceBody={"# 旧标题\n\n初稿"} />);
    fireEvent.click(screen.getByRole("button", { name: /Auto-fill|自动填充/ }));
    view.rerender(<Harness {...props} sourceBody={"# 新标题\n\n更正后的正文"} />);
    expect(screen.getByDisplayValue("手写标题")).toBeTruthy();
    expect(screen.getByDisplayValue("初稿")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Keep current title|保留当前标题/ }));
    expect(
      screen.queryByRole("button", { name: /Update publishing title|更新发布标题/ }),
    ).toBeNull();
    fireEvent.click(screen.getByText(/Compare current and suggested text|对比当前文案与建议/));
    expect(screen.getByText("更正后的正文")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Update publishing body|更新发布正文/ }));
    expect(screen.getByDisplayValue("更正后的正文")).toBeTruthy();
    expect(screen.getByDisplayValue("手写标题")).toBeTruthy();
    expect(screen.getByRole("button", { name: "#保留" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("仅排版变化不重复提醒，清空建议需要作者确认", () => {
    const view = render(<Harness sourceBody={"# 旧标题\n\n正文"} />);
    fireEvent.click(screen.getByRole("button", { name: /Auto-fill|自动填充/ }));
    view.rerender(<Harness sourceBody={"# 旧标题\n\n**正文**"} />);
    expect(screen.queryByRole("status")).toBeNull();
    view.rerender(<Harness sourceBody="正文" />);
    expect(screen.getByDisplayValue("旧标题")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Update publishing title|更新发布标题/ }));
    expect(screen.getByRole("textbox", { name: /^Title$|^标题$/ })).toHaveProperty("value", "");
  });

  it("没有一级标题时不提供无效的补标题操作", () => {
    render(<Harness sourceBody="没有标题" content="手写正文" />);
    expect(
      screen.getByRole("button", { name: /Auto-fill|自动填充/ }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("图片正文为空时禁用自动填充按钮", () => {
    render(<Harness sourceBody="   " />);
    expect(
      screen.getByRole("button", { name: /Auto-fill|自动填充/ }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("复制发布正文时自动带上规范化标签", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<Harness content="发布正文" tags={["AI", "效率工具"]} />);

    fireEvent.click(screen.getByRole("button", { name: /Copy body and tags|复制正文与标签/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("发布正文\n\n#AI #效率工具"));
  });
});
