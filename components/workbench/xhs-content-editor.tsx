"use client";

import { Copy, Download, Wand2, X } from "lucide-react";
import * as React from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

import { SettingCard } from "@/components/common/setting-card";
import { useT } from "@/components/providers/prefs-provider";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { useImeGuard } from "@/hooks/use-ime-guard";
import {
  formatXhsPublishBody,
  suggestXhsMetadata,
  type XhsMetadata,
} from "@/lib/markdown/xhs-frontmatter";
import { XHS_INPUT_LIMITS, XHS_LIMITS } from "@/lib/themes/xhs";
import { cn } from "@/lib/utils";

const TAG_LIMIT = 10;

export interface XhsPublishingProps {
  metadata: XhsMetadata;
  xhsCopySource?: Pick<XhsMetadata, "title" | "content">;
  onMetadataChange: (
    patch: Partial<XhsMetadata>,
    source: Pick<XhsMetadata, "title" | "content">,
  ) => void;
}

/** 内容编辑区的卡片：右上角固定是字数计数，超限时整张卡片描边变红。 */
function CountedCard({
  title,
  description,
  count,
  overLimit = false,
  children,
}: {
  title: string;
  description: string;
  count: string;
  overLimit?: boolean;
  children: React.ReactNode;
}) {
  return (
    <SettingCard
      title={title}
      description={description}
      className={cn("space-y-3 transition-colors", overLimit && "border-destructive/60")}
      action={
        <span
          className={cn(
            "shrink-0 rounded-full border border-border px-2.5 py-0.5 text-[11px] tabular-nums text-muted-foreground",
            overLimit && "border-destructive/40 bg-destructive/10 font-medium text-destructive",
          )}
        >
          {count}
        </span>
      }
    >
      {children}
    </SettingCard>
  );
}

export function XhsContentEditor({
  sourceBody,
  metadata,
  xhsCopySource,
  onMetadataChange,
  children,
  publish,
}: XhsPublishingProps & {
  sourceBody: string;
  children?: React.ReactNode;
  publish?: { disabled: boolean; exporting: boolean; onExport: () => void };
}) {
  const t = useT();
  const ime = useImeGuard();
  const [tagDraft, setTagDraft] = React.useState({ text: "", submitted: false });
  const titleLimitId = React.useId();
  const unaddedTagsId = React.useId();
  const titleLength = Array.from(metadata.title).length;
  const titleExcess = titleLength - XHS_LIMITS.contentTitle;
  const titleOverLimit = titleExcess > 0;

  const suggested = React.useMemo(() => suggestXhsMetadata(sourceBody), [sourceBody]);
  const change = React.useCallback(
    (patch: Partial<XhsMetadata>) => onMetadataChange(patch, suggested),
    [onMetadataChange, suggested],
  );
  const changedFields = (["title", "content"] as const).filter(
    (field) =>
      xhsCopySource &&
      metadata[field].trim() &&
      xhsCopySource[field] !== suggested[field] &&
      metadata[field] !== suggested[field],
  );
  const fillTitle = !metadata.title.trim() && Boolean(suggested.title);
  const fillContent = !metadata.content.trim() && Boolean(suggested.content);

  const copyPublishText = React.useCallback(
    async (text: string, doneKey: "xhs.copyTitleDone" | "xhs.copyBodyTagsDone") => {
      if (!text.trim()) {
        toast.error(t("xhs.copyPublishEmpty"));
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        const excess = Array.from(text).length - XHS_LIMITS.contentTitle;
        if (doneKey === "xhs.copyTitleDone" && excess > 0) {
          toast.success(t(doneKey), { description: t("xhs.titleExcess", { n: excess }) });
        } else {
          toast.success(t(doneKey));
        }
      } catch {
        toast.error(t("xhs.copyPublishFailed"));
      }
    },
    [t],
  );

  const candidates = [...new Set(tagDraft.text.split(/[,，#\s]+/).filter(Boolean))].filter(
    (tag) => !metadata.tags.includes(tag),
  );
  const available = Math.max(0, TAG_LIMIT - metadata.tags.length);
  const added = candidates.slice(0, available);
  const unadded = candidates.slice(available);
  const tags = [...metadata.tags, ...added];
  const commitTags = () => {
    if (!tagDraft.text) return;
    if (added.length) change({ tags });
    setTagDraft({ text: unadded.join(" "), submitted: unadded.length > 0 });
  };
  const bodyToCopy = formatXhsPublishBody({
    ...metadata,
    tags: tagDraft.submitted ? metadata.tags : tags,
  });
  const copyButtons = (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        disabled={!metadata.title.trim()}
        onClick={() => void copyPublishText(metadata.title.trim(), "xhs.copyTitleDone")}
      >
        <Copy className={publish ? "max-sm:hidden" : undefined} />
        {t("xhs.copyTitle")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5"
        disabled={!bodyToCopy}
        aria-label={t("xhs.copyBodyTags")}
        onClick={() => void copyPublishText(bodyToCopy, "xhs.copyBodyTagsDone")}
      >
        <Copy className={publish ? "max-sm:hidden" : undefined} />
        {publish ? (
          <>
            <span className="sm:hidden">{t("xhs.copyBodyShort")}</span>
            <span className="max-sm:hidden">{t("xhs.copyBodyTags")}</span>
          </>
        ) : (
          t("xhs.copyBodyTags")
        )}
      </Button>
    </>
  );
  return (
    <div className={publish ? "flex min-h-0 flex-col" : undefined}>
      <div
        data-publish-scroll={publish ? "" : undefined}
        className={
          publish ? "min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 sm:px-6" : undefined
        }
      >
        <div className="@container/publish-text mx-auto min-w-0 w-full max-w-2xl space-y-4">
          {children}
          {changedFields.length > 0 && (
            <section className="space-y-3 rounded-lg border border-warning/50 bg-card p-3 text-sm">
              <p role="status" className="font-medium">
                {t("xhs.sourceChanged")}
              </p>
              {changedFields.map((field) => (
                <div key={field} className="space-y-2">
                  <p className="font-medium">
                    {t(field === "title" ? "xhs.textTitle" : "xhs.textContent")}
                  </p>
                  <details className="text-xs">
                    <summary className="cursor-pointer">{t("xhs.compareCopy")}</summary>
                    <dl className="mt-2 grid gap-1">
                      <dt className="text-muted-foreground">{t("xhs.currentCopy")}</dt>
                      <dd className="whitespace-pre-wrap break-words">{metadata[field]}</dd>
                      <dt className="text-muted-foreground">{t("xhs.suggestedCopy")}</dt>
                      <dd className="whitespace-pre-wrap break-words">
                        {suggested[field] || t("xhs.emptySuggestion")}
                      </dd>
                    </dl>
                  </details>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => change({ [field]: suggested[field] })}
                    >
                      {t(field === "title" ? "xhs.updatePublishTitle" : "xhs.updatePublishBody")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => change({ [field]: metadata[field] })}
                    >
                      {t(field === "title" ? "xhs.keepPublishTitle" : "xhs.keepPublishBody")}
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}
          <div className="flex flex-col items-stretch gap-3 rounded-lg border border-dashed border-border bg-card/50 px-4 py-3 @xl/publish-text:flex-row @xl/publish-text:items-center">
            <p className="min-w-0 flex-1 text-xs leading-5 text-muted-foreground">
              {t("xhs.autoFillFromBodyDesc")}
            </p>
            <div className="flex min-w-0 flex-wrap gap-2 @xl/publish-text:justify-end">
              {!publish && copyButtons}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5"
                disabled={!fillTitle && !fillContent}
                onClick={() =>
                  change({
                    ...(fillTitle && { title: suggested.title }),
                    ...(fillContent && { content: suggested.content }),
                  })
                }
              >
                <Wand2 className="size-3.5" />
                {t("xhs.autoFillFromBody")}
              </Button>
            </div>
          </div>

          <CountedCard
            title={t("xhs.textTitle")}
            description={t("xhs.textTitleDesc")}
            overLimit={titleOverLimit}
            count={t("xhs.fieldCount", {
              current: titleLength,
              limit: XHS_LIMITS.contentTitle,
            })}
          >
            <Input
              value={metadata.title}
              maxLength={XHS_INPUT_LIMITS.contentTitle}
              aria-invalid={titleOverLimit}
              aria-describedby={titleOverLimit ? titleLimitId : undefined}
              aria-label={t("xhs.textTitle")}
              placeholder={t("xhs.textTitlePlaceholder")}
              className={cn(
                "bg-background font-medium",
                publish && "max-sm:text-base",
                titleOverLimit && "border-destructive focus-visible:border-destructive",
              )}
              onChange={(event) => change({ title: event.target.value })}
            />
            <p
              id={titleLimitId}
              className="text-xs text-destructive empty:hidden"
              aria-live="polite"
            >
              {titleOverLimit ? t("xhs.titleExcess", { n: titleExcess }) : null}
            </p>
          </CountedCard>

          <CountedCard
            title={t("xhs.textContent")}
            description={t("xhs.textContentDesc")}
            count={t("xhs.fieldCount", {
              current: Array.from(metadata.content).length,
              limit: XHS_LIMITS.contentBody,
            })}
          >
            <Textarea
              value={metadata.content}
              maxLength={XHS_LIMITS.contentBody}
              aria-label={t("xhs.textContent")}
              placeholder={t("xhs.textContentPlaceholder")}
              className={cn(
                "min-h-72 resize-y bg-background text-sm leading-6",
                publish && "max-sm:min-h-36 max-sm:text-base",
              )}
              onChange={(event) => change({ content: event.target.value })}
            />
          </CountedCard>

          <CountedCard
            title={t("xhs.tags")}
            description={t("xhs.tagsDesc")}
            count={t("xhs.tagCount", { current: metadata.tags.length, limit: TAG_LIMIT })}
          >
            <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 focus-within:border-ring">
              {metadata.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-brand-primary transition-colors hover:border-destructive/40 hover:text-destructive"
                  title={t("xhs.removeTag")}
                  onClick={() => change({ tags: metadata.tags.filter((item) => item !== tag) })}
                >
                  #{tag}
                  <X className="size-3" />
                </button>
              ))}
              <input
                value={tagDraft.text}
                aria-label={t("xhs.tags")}
                aria-describedby={tagDraft.submitted ? unaddedTagsId : undefined}
                placeholder={metadata.tags.length ? "" : t("xhs.tagsPlaceholder")}
                className={cn(
                  "min-w-32 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground",
                  publish && "max-sm:text-base",
                )}
                onChange={(event) => setTagDraft({ text: event.target.value, submitted: false })}
                {...ime.compositionProps}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  // 拼音候选词的确认回车不是「加标签」。
                  if (ime.isComposing(event)) return;
                  event.preventDefault();
                  commitTags();
                }}
                onBlur={() => {
                  if (!tagDraft.submitted) commitTags();
                }}
              />
            </div>
            <p
              id={unaddedTagsId}
              className="text-xs wrap-anywhere text-warning empty:hidden"
              aria-live="polite"
            >
              {tagDraft.submitted
                ? t("xhs.tagsUnadded", {
                    limit: TAG_LIMIT,
                    tags: tagDraft.text
                      .split(" ")
                      .map((tag) => `#${tag}`)
                      .join(" "),
                  })
                : null}
            </p>
          </CountedCard>
        </div>
      </div>
      {publish && (
        <footer
          className="shrink-0 space-y-2 border-t border-border px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3"
          onClickCapture={() => {
            // 触屏点击按钮时，标签输入框可能仍有焦点；导出前先提交最后一批标签。
            if (!tagDraft.submitted && tagDraft.text) flushSync(commitTags);
          }}
        >
          <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:justify-end">
            {copyButtons}
            <Button
              type="button"
              size="sm"
              disabled={publish.disabled}
              onClick={publish.onExport}
              aria-label={publish.exporting ? t("creator.checking") : t("creator.publishPackage")}
            >
              <Download className="max-sm:hidden" />
              <span className="sm:hidden">
                {publish.exporting ? t("creator.checking") : t("creator.downloadZip")}
              </span>
              <span className="max-sm:hidden">
                {publish.exporting ? t("creator.checking") : t("creator.publishPackage")}
              </span>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground max-sm:sr-only">{t("creator.packageHint")}</p>
        </footer>
      )}
    </div>
  );
}
