import { useQuery } from "@tanstack/react-query";
import { BookOpen, ExternalLink, MessageSquarePlus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { lawLookupQueryOptions } from "@/client/lib/queries";
import type { LawMention } from "@/shared/domain/law";
import { detectLawSpans } from "@/shared/law-parser";

function LawHoverChip({
  mention,
  onAskAboutLaw,
}: {
  readonly mention: LawMention;
  readonly onAskAboutLaw?: ((mention: LawMention) => void) | undefined;
}) {
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const query = useQuery({
    ...lawLookupQueryOptions(mention.lawTitle, mention.articleNumber),
    enabled: open,
  });

  const handleMouseEnter = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    openTimer.current = setTimeout(() => setOpen(true), 220);
  };

  const handleMouseLeave = () => {
    if (openTimer.current) {
      clearTimeout(openTimer.current);
      openTimer.current = null;
    }
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  };

  return (
    <span
      className="relative inline-block align-baseline"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popoverId}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        className="inline rounded-sm border-b-2 border-dotted border-recourt-brandblue/70 bg-[#eef2ff]/60 px-0.5 font-medium text-recourt-brandblue hover:bg-[#dfe7ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-recourt-brandblue"
      >
        {mention.label}
      </button>

      {open ? (
        <span
          id={popoverId}
          role="dialog"
          aria-label={`${mention.label}の法令情報`}
          className="absolute left-0 top-full z-50 mt-2 block w-[min(22rem,calc(100vw-2.5rem))] rounded-xl border border-[#cfd9f0] bg-white p-4 text-left text-xs leading-[1.75] text-[#283556] shadow-[0_14px_38px_rgba(0,9,103,0.18)]"
        >
          <span className="flex items-start justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-recourt-brandblue">
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{query.data?.lawTitle ?? mention.lawTitle}</span>
            </span>
            {query.data ? (
              <span className="shrink-0 rounded-full bg-[#eef2ff] px-2 py-0.5 text-[10px] font-medium text-recourt-brandblue">
                {query.data.source === "mock"
                  ? "e-Gov モック"
                  : query.data.source === "cache"
                    ? "e-Gov (キャッシュ)"
                    : "e-Gov 法令API"}
              </span>
            ) : null}
          </span>

          {query.isPending ? (
            <span className="mt-2 block text-[#637194]">e-Gov 法令情報を取得しています…</span>
          ) : query.isError ? (
            <span className="mt-2 block text-[#9b3530]">
              法令情報を取得できませんでした。e-Gov 法令検索で直接ご確認ください。
            </span>
          ) : query.data ? (
            <>
              <span className="mt-1 block text-[11px] text-[#637194]">
                {query.data.lawNum}
                {query.data.articleNumber ? ` · 第${query.data.articleNumber}条` : ""}
                {query.data.articleTitle ? `（${query.data.articleTitle}）` : ""}
              </span>
              <span className="mt-2.5 block rounded-lg bg-[#f7f9ff] p-2.5 text-[12px] leading-[1.7] text-[#1f2d4d]">
                {query.data.excerpt}
              </span>
              <span className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <a
                  href={query.data.egovUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-recourt-brandblue underline underline-offset-2 hover:opacity-80"
                >
                  e-Gov 原文を見る
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                {onAskAboutLaw ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onAskAboutLaw(mention);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#cfd9f0] bg-white px-2 py-1 text-[11px] font-medium text-[#24345c] hover:border-recourt-brandblue hover:text-recourt-brandblue"
                  >
                    <MessageSquarePlus className="h-3 w-3" aria-hidden="true" />
                    AIに質問
                  </button>
                ) : null}
              </span>
            </>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

export default function LawAwareText({
  text,
  lawMentions = [],
  onAskAboutLaw,
  className,
}: {
  readonly text: string;
  readonly lawMentions?: ReadonlyArray<LawMention>;
  readonly onAskAboutLaw?: ((mention: LawMention) => void) | undefined;
  readonly className?: string;
}) {
  const spans = detectLawSpans(text, lawMentions);

  if (spans.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const parts: Array<React.ReactNode> = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      parts.push(<span key={`t-${cursor}`}>{text.slice(cursor, span.start)}</span>);
    }
    parts.push(
      <LawHoverChip
        key={`l-${span.start}-${span.end}`}
        mention={span.mention}
        onAskAboutLaw={onAskAboutLaw}
      />,
    );
    cursor = span.end;
  }

  if (cursor < text.length) {
    parts.push(<span key={`t-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return <span className={className}>{parts}</span>;
}
