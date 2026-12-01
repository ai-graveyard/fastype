import { act, render } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { MarkdownEditor, type EditorApi } from "@/components/editor/markdown-editor";

describe("CodeMirror 文档撤销历史", () => {
  it("同步外部草稿只更新编辑器，后续实际输入才通知保存", () => {
    const ref = createRef<EditorApi>();
    const onChange = vi.fn();
    const props = { ref, onChange, resetKey: "draft", ariaLabel: "编辑区" };
    const view = render(<MarkdownEditor {...props} value="旧稿" />);
    view.rerender(<MarkdownEditor {...props} value="另一页已保存" />);
    expect(ref.current!.getValue()).toBe("另一页已保存");
    expect(onChange).not.toHaveBeenCalled();
    act(() => ref.current!.replaceDocument("两页都已编辑"));
    expect(onChange).toHaveBeenCalledWith("两页都已编辑");
  });
});
