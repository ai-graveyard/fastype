import { act, cleanup, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DocumentProvider,
  useDocument,
  __resetDraftForTests,
} from "@/components/providers/document-provider";
import { PrefsProvider } from "@/components/providers/prefs-provider";
import { downloadText } from "@/lib/file";
import { importDataUrls, inlineImageRefsStrict } from "@/lib/image/library";
import { StorageKey, __resetStorageStateForTests } from "@/lib/storage";

vi.mock("@/lib/image/library", () => ({
  importDataUrls: vi.fn(),
  inlineImageRefsStrict: vi.fn(),
  sweepUnusedImages: vi.fn(async () => 0),
}));

vi.mock("@/lib/file", async (original) => ({
  ...(await original<typeof import("@/lib/file")>()),
  downloadText: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { warning: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

let current: ReturnType<typeof useDocument>;

function Probe() {
  const value = useDocument();
  useEffect(() => {
    current = value;
  }, [value]);
  return null;
}

async function mountDocument() {
  await act(async () => {
    render(
      <PrefsProvider>
        <DocumentProvider>
          <Probe />
        </DocumentProvider>
      </PrefsProvider>,
    );
  });
}

function unloadPrevented() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("文档异步操作与身份", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetDraftForTests();
    vi.useFakeTimers();
    vi.mocked(importDataUrls)
      .mockReset()
      .mockImplementation(async (content) => ({ content, imported: 0, skipped: 0 }));
    vi.mocked(inlineImageRefsStrict)
      .mockReset()
      .mockImplementation(async (content) => ({ content, unresolvedIds: [] }));
    vi.mocked(downloadText).mockClear();
    window.localStorage.setItem(
      StorageKey.draft,
      JSON.stringify({ v: 1, data: { content: "", filename: "article.md", savedAt: 1 } }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    __resetStorageStateForTests();
  });

  it("两个标签页发生冲突时，下载本页副本保留两份内容，冲突提示继续显示", async () => {
    await mountDocument();
    act(() => current.setContent("本页改稿"));
    act(() => {
      window.localStorage.setItem(
        StorageKey.draft,
        JSON.stringify({
          v: 1,
          data: { filename: "article.md", content: "另一页定稿", savedAt: 1 },
        }),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: StorageKey.draft }));
      vi.advanceTimersByTime(3_000);
    });
    expect(current.draftConflict).toBe(true);
    expect(unloadPrevented()).toBe(true);
    await act(async () => {
      await current.downloadMarkdown();
    });
    expect(downloadText).toHaveBeenCalledWith("本页改稿", "article.md");
    expect(JSON.parse(window.localStorage.getItem(StorageKey.draft)!).data.content).toBe(
      "另一页定稿",
    );
    expect(current.draftConflict).toBe(true);
    expect(current.autoSavePending).toBe(true);
    expect(unloadPrevented()).toBe(false);
  });
});
