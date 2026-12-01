"use client";

import { Copy } from "lucide-react";
import * as React from "react";
import { useT } from "@/components/providers/prefs-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { DialogTitle } from "@/components/ui/dialog";
import {
  XhsContentEditor,
  type XhsPublishingProps,
} from "@/components/workbench/xhs-content-editor";
import { WechatCoverEditor } from "@/components/workbench/wechat-cover-editor";
import { formatXhsPublishBody } from "@/lib/markdown/xhs-frontmatter";
import { XHS_LIMITS } from "@/lib/themes/xhs";
import type { WechatCompatibilityIssue } from "@/lib/render/wechat";

export function PublishDialog({
  open,
  onOpenChange,
  platform,
  metadata,
  xhsCopySource,
  onMetadataChange,
  source,
  total,
  overflowPages,
  failedImages,
  exporting,
  onExport,
  onCopyWechat,
  onDownloadHtml,
  articleDocument,
  title,
  docBase,
  issues,
  onLocateIssue,
}: XhsPublishingProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: "xhs" | "wechat";
  source: string;
  total: number;
  overflowPages: number[];
  failedImages: number;
  exporting: boolean;
  onExport: () => void;
  onCopyWechat: () => void;
  onDownloadHtml: () => void;
  articleDocument: string;
  title: string;
  docBase: string;
  issues: WechatCompatibilityIssue[];
  onLocateIssue: (issue: WechatCompatibilityIssue) => void;
}) {
  const t = useT();
  const titleExcess = Array.from(metadata.title).length - XHS_LIMITS.contentTitle;
  const bodyExcess = Array.from(formatXhsPublishBody(metadata)).length - XHS_LIMITS.contentBody;
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const fitViewport = React.useCallback((dialog: HTMLDivElement | null) => {
    const viewport = window.visualViewport;
    if (!dialog || !viewport) return;
    const update = () => {
      dialog.style.setProperty("--publish-height", `${viewport.height}px`);
      dialog.style.setProperty("--publish-center", `${viewport.offsetTop + viewport.height / 2}px`);
    };
    const resize = () => {
      update();
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !dialog.contains(field)) return;
      const scroller = field.closest<HTMLElement>("[data-publish-scroll]");
      if (!scroller) return;
      const box = field.getBoundingClientRect();
      const area = scroller.getBoundingClientRect();
      if (!area.height || box.height > area.height) return;
      const scrollScale = scroller.offsetHeight / area.height;
      if (box.bottom > area.bottom)
        scroller.scrollTop += (box.bottom - area.bottom) * scrollScale + 8;
      else if (box.top < area.top) scroller.scrollTop += (box.top - area.top) * scrollScale - 8;
    };
    update();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  const checks = (
    <div
      className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-sm sm:p-4"
      role="status"
    >
      {platform === "xhs" ? (
        <>
          <p className="font-medium">{t("creator.checkPages", { n: total })}</p>
          {total > XHS_LIMITS.imagePages ? (
            <p className="text-warning">
              {t("xhs.previewPageLimitOver", { max: XHS_LIMITS.imagePages })}
            </p>
          ) : null}
          {overflowPages.length ? (
            <p className="text-warning">
              {t("creator.overflow", { pages: overflowPages.join(", ") })}
            </p>
          ) : null}
          {!metadata.title.trim() || !metadata.content.trim() ? (
            <p className="text-muted-foreground">{t("creator.publishTextMissing")}</p>
          ) : null}
          {titleExcess > 0 && (
            <p className="text-destructive">{t("xhs.titleExcess", { n: titleExcess })}</p>
          )}
          {bodyExcess > 0 && (
            <p className="text-destructive">{t("xhs.bodyExcess", { n: bodyExcess })}</p>
          )}
          <p className="text-xs text-muted-foreground">{t("creator.exportCheck")}</p>
        </>
      ) : (
        <>
          <p className="font-medium">{t("creator.wechatCompat")}</p>
          <p className="text-xs text-muted-foreground">{t("wechat.disclaimer")}</p>
          {issues.map((issue, index) => (
            <button
              type="button"
              className="block text-left text-xs text-warning underline underline-offset-4"
              key={index}
              onClick={() => {
                onOpenChange(false);
                onLocateIssue(issue);
              }}
            >
              {t(issue.warning)} {issue.preview.slice(0, 60)} · {t("wechat.compatLocate")}
            </button>
          ))}
          <p className="text-xs text-muted-foreground">{t("creator.wechatImageHint")}</p>
        </>
      )}
      {failedImages ? (
        <p className="text-destructive">{t("creator.imagesFailed", { n: failedImages })}</p>
      ) : null}
    </div>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={fitViewport}
        closeLabel={t("common.close")}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          headingRef.current?.focus({ preventScroll: true });
        }}
        className="flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0 transition-none max-sm:top-[var(--publish-center,50dvh)] max-sm:max-h-[calc(var(--publish-height,100dvh)_-_1rem)] max-sm:w-[calc(100%_-_1rem)]"
      >
        <DialogHeader className="shrink-0 px-3 pt-3 pb-2 pr-12 sm:px-6 sm:pt-5 sm:pb-4">
          <DialogTitle ref={headingRef} tabIndex={-1} className="outline-none">
            {t("creator.publish")}
          </DialogTitle>
          <DialogDescription className="max-sm:sr-only">
            {t("creator.publishDesc")}
          </DialogDescription>
        </DialogHeader>
        {platform === "xhs" ? (
          <XhsContentEditor
            sourceBody={source}
            metadata={metadata}
            xhsCopySource={xhsCopySource}
            onMetadataChange={onMetadataChange}
            publish={{ onExport, exporting, disabled: exporting || total === 0 }}
          >
            {checks}
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              {t("creator.previewBack")}
            </Button>
          </XhsContentEditor>
        ) : (
          <div
            data-publish-scroll
            className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-3 pb-4 sm:px-6"
          >
            {checks}
            <div className="flex flex-wrap gap-2">
              <Button onClick={onCopyWechat}>
                <Copy />
                {t("creator.wechatCopy")}
              </Button>
              <Button variant="outline" onClick={onDownloadHtml}>
                {t("wechat.downloadHtml")}
              </Button>
            </div>
            <details className="border-t border-border pt-4" data-testid="wechat-publish-assets">
              <summary className="cursor-pointer text-sm font-medium">
                {t("creator.wechatAssets")}
              </summary>
              <div className="mt-4">
                <WechatCoverEditor
                  publishOnly
                  documentTitle={title}
                  docBaseName={docBase}
                  articleDocument={articleDocument}
                />
              </div>
            </details>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
