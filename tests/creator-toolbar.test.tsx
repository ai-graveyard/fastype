import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CreatorToolbar } from "@/components/workbench/creator-toolbar";
import { translate, type TKey, type TParams } from "@/lib/i18n";

const mocks = vi.hoisted(() => ({
  content: "current draft",
  setContent: vi.fn(),
  checkpoint: vi.fn(),
  restoreSnapshot: vi.fn(),
  snapshots: [{ id: "old", filename: "old.md", content: "old content", savedAt: 1 }],
}));

vi.mock("@/components/providers/document-provider", () => ({
  useDocument: () => ({
    content: mocks.content,
    setContent: mocks.setContent,
    checkpoint: mocks.checkpoint,
    restoreSnapshot: mocks.restoreSnapshot,
  }),
}));

vi.mock("@/components/providers/prefs-provider", () => ({
  usePrefs: () => ({
    locale: "zh",
    t: (key: TKey, params?: TParams) => translate("zh", key, params),
  }),
}));

vi.mock("@/lib/storage/history", () => ({ readHistory: () => mocks.snapshots }));
vi.mock("@/components/workbench/scene-picker", () => ({
  ScenePicker: () => <div data-testid="scene-gallery" />,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function mountToolbar() {
  const onEdit = vi.fn();
  render(
    <CreatorToolbar
      view="xhs"
      onPublish={vi.fn()}
      onEdit={onEdit}
      blocks={[]}
      layout={{ breakBefore: [], keepHeadings: true }}
      onLayoutChange={vi.fn()}
    />,
  );
  return { onEdit };
}

describe("历史版本列表", () => {
  afterEach(cleanup);

  it("同名历史版本以正文标题区分，没有标题时显示文件名", () => {
    mocks.snapshots = [
      {
        id: "a",
        filename: "same.md",
        content:
          "---\nxhs:\n  title: 发布标题\n---\n```md\n# 代码示例\n```\n# **运河手记**\n\n正文。",
        savedAt: 2,
      },
      { id: "b", filename: "same.md", content: "## 阳台薄荷", savedAt: 1 },
      { id: "c", filename: "untitled.md", content: "只有正文", savedAt: 0 },
    ];
    mountToolbar();
    fireEvent.click(screen.getByRole("button", { name: "历史版本" }));
    const first = screen.getByRole("button", { name: /^查看版本 运河手记/ });
    const second = screen.getByRole("button", { name: /^查看版本 阳台薄荷/ });
    for (const version of [first, second]) {
      expect(within(version).getByText("same.md")).toBeTruthy();
      expect(version.textContent).toMatch(/\d+ 字/);
    }
    expect(screen.getByRole("button", { name: /^查看版本 untitled\.md/ })).toBeTruthy();
    fireEvent.click(second);
    expect(screen.getByLabelText("版本内容").textContent).toBe("## 阳台薄荷");
  });
});
