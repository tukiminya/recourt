import { BookText, ChevronDown, ExternalLink, Sparkles, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import LawAwareText from "@/client/components/LawAwareText";
import { streamExplainCase } from "@/client/lib/api-client";
import type { CaseDetail } from "@/shared/domain/case";
import type { LawMention } from "@/shared/domain/law";
import {
  READING_DEPTHS,
  READING_SECTIONS,
  type ReadingDepth,
  type ReadingParagraph,
  type ReadingSection,
} from "@/shared/domain/reading";

export default function CaseGuidePanel({
  courtCase,
  judgeId,
  section,
  depth,
  onSectionChange,
  onDepthChange,
  onAskAboutLaw,
}: {
  readonly courtCase: CaseDetail;
  readonly judgeId?: string | undefined;
  readonly section: ReadingSection;
  readonly depth: ReadingDepth;
  readonly onSectionChange: (next: ReadingSection) => void;
  readonly onDepthChange: (next: ReadingDepth) => void;
  readonly onAskAboutLaw: (mention: LawMention) => void;
}) {
  const [paragraphs, setParagraphs] = useState<ReadonlyArray<ReadingParagraph>>([]);
  const [toolLogs, setToolLogs] = useState<ReadonlyArray<string>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const cacheRef = useRef(
    new Map<
      string,
      { paragraphs: ReadonlyArray<ReadingParagraph>; toolLogs: ReadonlyArray<string> }
    >(),
  );

  const cacheKey = `${courtCase.id}:${judgeId ?? "all"}:${section}:${depth}:${retryCount}`;

  useEffect(() => {
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setParagraphs(cached.paragraphs);
      setToolLogs(cached.toolLogs);
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    const collectedParagraphs: Array<ReadingParagraph> = [];
    const collectedTools: Array<string> = [];

    setParagraphs([]);
    setToolLogs([]);
    setError("");
    setLoading(true);

    void streamExplainCase(
      courtCase.id,
      {
        section,
        depth,
        ...(judgeId ? { judgeId } : {}),
      },
      (event) => {
        if (controller.signal.aborted) return;
        if (event.type === "tool") {
          collectedTools.push(event.label);
          setToolLogs([...collectedTools]);
        } else if (event.type === "paragraph") {
          collectedParagraphs.push(event.paragraph);
          setParagraphs([...collectedParagraphs]);
        }
      },
      controller.signal,
    )
      .then(() => {
        if (!controller.signal.aborted && collectedParagraphs.length > 0) {
          cacheRef.current.set(cacheKey, {
            paragraphs: collectedParagraphs,
            toolLogs: collectedTools,
          });
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "AI 解説の生成に失敗しました。");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [cacheKey, courtCase.id, depth, judgeId, section]);

  const activeSectionMeta =
    READING_SECTIONS.find((item) => item.key === section) ?? READING_SECTIONS[0];

  return (
    <div className="rounded-2xl border border-[#dce4f2] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-recourt-brandblue" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#18233d]">AI 判例ガイド（e-Gov 法令連携）</h3>
        </div>

        <div className="inline-flex rounded-lg border border-[#d6e0f2] bg-[#f7f9ff] p-0.5 text-[11px]">
          {READING_DEPTHS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onDepthChange(item.key)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                depth === item.key ? "bg-recourt-brandblue text-white" : "text-[#4a597a]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* セクション切替タブ */}
      <div className="mt-3 flex flex-wrap gap-1.5 border-b border-[#e8edf6] pb-3">
        {READING_SECTIONS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onSectionChange(item.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              section === item.key
                ? "bg-[#eef2ff] font-semibold text-recourt-brandblue"
                : "text-[#5c6a88] hover:bg-[#f6f8fd]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {activeSectionMeta ? (
        <p className="mt-3 text-xs font-semibold text-[#3a4a70]">{activeSectionMeta.title}</p>
      ) : null}

      {/* e-Gov ツールコール実行ログ */}
      {toolLogs.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {toolLogs.map((label, index) => (
            <span
              key={`${label}-${index}`}
              className="inline-flex items-center gap-1 rounded-full border border-[#d6e0f2] bg-[#f4f7ff] px-2.5 py-0.5 text-[11px] font-medium text-[#2c4180]"
            >
              <Wrench className="h-3 w-3" aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      ) : null}

      {/* 解説段落 */}
      <div className="mt-4 space-y-4">
        {loading && paragraphs.length === 0 ? (
          <div className="space-y-2.5">
            <div className="h-4 w-5/6 animate-pulse rounded bg-[#edf1f9]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#edf1f9]" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-[#edf1f9]" />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setRetryCount((n) => n + 1)}
              className="mt-2 font-semibold underline"
            >
              もう一度生成する
            </button>
          </div>
        ) : null}

        {paragraphs.map((paragraph, index) => (
          <div
            key={`${section}-${index}`}
            className={`rounded-xl border p-3.5 text-sm leading-[1.85] ${
              paragraph.kind === "explanation"
                ? "border-[#e2e9f7] bg-[#f9fbff] text-[#344366]"
                : paragraph.kind === "unavailable"
                  ? "border-amber-200 bg-amber-50/60 text-amber-950"
                  : "border-[#e6ecf6] bg-white text-[#18233d]"
            }`}
          >
            {paragraph.kind === "explanation" ? (
              <span className="mb-1.5 inline-block rounded bg-[#e8eeff] px-1.5 py-0.5 text-[10px] font-semibold text-recourt-brandblue">
                補足・視点の整理
              </span>
            ) : null}
            <p>
              <LawAwareText
                text={paragraph.text}
                lawMentions={paragraph.lawMentions}
                onAskAboutLaw={onAskAboutLaw}
              />
            </p>

            {paragraph.citations.length > 0 ? (
              <details className="group mt-3 border-t border-[#eef1f8] pt-2">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] font-medium text-[#4a597a] hover:text-recourt-brandblue">
                  <BookText className="h-3.5 w-3.5" aria-hidden="true" />
                  根拠の原文抜粋（{paragraph.citations.length}件）
                  <ChevronDown
                    className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <ul className="mt-2 space-y-2">
                  {paragraph.citations.map((citation) => (
                    <li
                      key={citation.passageKey}
                      className="rounded-lg bg-[#f7f9ff] p-2.5 text-xs leading-relaxed text-[#384669]"
                    >
                      <div className="mb-1 flex items-center justify-between text-[10px] text-[#637194]">
                        <span>
                          箇所 {citation.passageKey} · p.{citation.page}
                        </span>
                        <a
                          href={citation.pdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-recourt-brandblue underline"
                        >
                          原文PDF
                          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                        </a>
                      </div>
                      <LawAwareText text={citation.excerpt} onAskAboutLaw={onAskAboutLaw} />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ))}
      </div>

      <p className="mt-4 text-[11px] text-[#6b7896]">
        ※ 点線下線の付いた法令名にカーソルを合わせるかタップすると、e-Gov
        法令情報から条文抜粋を表示します。
      </p>
    </div>
  );
}
