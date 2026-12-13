import { Link } from "@tanstack/react-router";
import { Calendar, ExternalLink, FileText, NotebookPen } from "lucide-react";
import { useRef, useState } from "react";
import LawAwareText from "@/client/components/LawAwareText";
import LoopStepper, { type LoopStepId } from "@/client/components/LoopStepper";
import OpinionForm from "@/client/features/opinions/OpinionForm";
import OpinionPlotView from "@/client/features/opinions/OpinionPlotView";
import CaseChatPanel from "@/client/features/reading/CaseChatPanel";
import CaseGuidePanel from "@/client/features/reading/CaseGuidePanel";
import { useLocalMemo } from "@/client/lib/local-memo";
import type { CaseDetail } from "@/shared/domain/case";
import { OPINION_KIND_LABELS } from "@/shared/domain/judge";
import type { LawMention } from "@/shared/domain/law";
import { REASON_LABEL_MAP, type ReasonId } from "@/shared/domain/opinion";
import type { ReadingDepth, ReadingSection, ReDiscussionContext } from "@/shared/domain/reading";

const scrollToElement = (elementId: string) => {
  const el = document.getElementById(elementId);
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
};

export default function CaseLoopWorkspace({
  courtCase,
  focusJudgeId,
}: {
  readonly courtCase: CaseDetail;
  readonly focusJudgeId?: string | undefined;
}) {
  const [activeStep, setActiveStep] = useState<LoopStepId>("understand");
  const [section, setSection] = useState<ReadingSection>("overview");
  const [depth, setDepth] = useState<ReadingDepth>("standard");
  const [myRequestIds, setMyRequestIds] = useState<Array<string>>([]);
  const [reDiscussion, setReDiscussion] = useState<ReDiscussionContext | null>(null);
  const [draftQuestion, setDraftQuestion] = useState<{ id: number; text: string } | null>(null);
  const draftCounter = useRef(0);

  const memoStorageKey = focusJudgeId ? `${courtCase.id}:${focusJudgeId}` : courtCase.id;
  const { memo, updateMemo, savedAt } = useLocalMemo(memoStorageKey);

  const handleSelectStep = (step: LoopStepId) => {
    setActiveStep(step);
    const idMap: Record<LoopStepId, string> = {
      understand: "step-understand",
      gather: "step-gather",
      plot: "step-plot",
      rediscuss: "step-rediscuss",
    };
    scrollToElement(idMap[step]);
  };

  const handleAskAboutLaw = (mention: LawMention) => {
    setActiveStep("understand");
    setDraftQuestion({
      id: ++draftCounter.current,
      text: `「${mention.label}」はこの裁判の判断や個別意見の中でどのように位置づけられていますか？`,
    });
    scrollToElement("case-chat-panel");
  };

  const handleStartReDiscussion = (context: ReDiscussionContext) => {
    setReDiscussion(context);
    setActiveStep("understand");
    const reasons = context.reasonIds
      .map((id) => REASON_LABEL_MAP[id as ReasonId] ?? id)
      .join("・");
    setDraftQuestion({
      id: ++draftCounter.current,
      text: `プロット上の「${context.clusterLabel}」（${reasons}）という視点を踏まえて、この判決の別の見方や対照的な個別意見と比較したいです。`,
    });
    scrollToElement("case-chat-panel");
  };

  return (
    <div className="space-y-6">
      <LoopStepper
        activeStep={activeStep}
        onSelectStep={handleSelectStep}
        hasReDiscussion={reDiscussion !== null}
      />

      {/* STEP 01: 理解する */}
      <section id="step-understand" aria-labelledby="step-understand-heading" className="space-y-5">
        <div className="rounded-2xl border border-[#dce4f2] bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#637194]">
              <span className="rounded-md bg-[#eef2ff] px-2 py-0.5 font-bold text-recourt-brandblue">
                STEP 01 · 理解する
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                {courtCase.decisionDate}
              </span>
              <span>·</span>
              <span>{courtCase.courtName}</span>
              <span>·</span>
              <span>{courtCase.caseNumber}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`${courtCase.pdfUrl}#page=${courtCase.conclusionPageStart}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfd9f0] bg-white px-3 py-1.5 text-xs font-medium text-recourt-brandblue hover:border-recourt-brandblue"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                裁判所の原文PDF (p.{courtCase.conclusionPageStart}-{courtCase.conclusionPageEnd})
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a
                href={courtCase.detailUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#e4eaf4] bg-[#f8fafe] px-3 py-1.5 text-xs text-[#4a597a] hover:text-recourt-brandblue"
              >
                判例詳細ページ
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <h2
            id="step-understand-heading"
            className="mt-3 text-xl font-bold text-[#18233d] sm:text-2xl"
          >
            {courtCase.title}
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-recourt-brandblue">
            問い: {courtCase.question}
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {courtCase.topics.map((topic) => (
              <Link
                key={topic.id}
                to="/"
                search={{ view: "topics", topics: topic.id, q: "" }}
                className="rounded-full bg-[#f1f4fc] px-2.5 py-0.5 text-[11px] font-medium text-[#3b4b72] hover:bg-[#dfe7ff] hover:text-recourt-brandblue"
              >
                #{topic.label}
              </Link>
            ))}
          </div>

          {/* 結論と個別意見の対比 */}
          <div className="mt-5 rounded-xl border border-[#e2e9f7] bg-[#f7f9ff] p-4">
            <h3 className="text-xs font-bold text-recourt-brandblue">
              裁判所の結論（p.{courtCase.conclusionPageStart}-{courtCase.conclusionPageEnd}）
            </h3>
            <p className="mt-1.5 text-sm leading-[1.85] text-[#18233d]">
              <LawAwareText text={courtCase.conclusion} onAskAboutLaw={handleAskAboutLaw} />
            </p>
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-bold text-[#24345c]">関与裁判官の立場・個別意見の対比</h3>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {courtCase.opinions.map((opinion) => {
                const isFocused = focusJudgeId === opinion.judgeId;
                return (
                  <div
                    key={opinion.judgeId}
                    className={`rounded-xl border p-4 ${
                      isFocused
                        ? "border-recourt-brandblue bg-[#f2f5ff]"
                        : "border-[#e4eaf4] bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to="/judges/$judgeId"
                        params={{ judgeId: opinion.judgeId }}
                        search={{ caseId: courtCase.id }}
                        className="text-sm font-bold text-[#18233d] hover:text-recourt-brandblue hover:underline"
                      >
                        {opinion.judgeName}
                      </Link>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          opinion.opinionKind === "dissenting"
                            ? "bg-rose-100 text-rose-800"
                            : opinion.opinionKind === "opinion"
                              ? "bg-amber-100 text-amber-800"
                              : opinion.opinionKind === "concurring"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-[#edf1f8] text-[#4a597a]"
                        }`}
                      >
                        {OPINION_KIND_LABELS[opinion.opinionKind]}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-[1.8] text-[#3a486b]">
                      <LawAwareText text={opinion.summary} onAskAboutLaw={handleAskAboutLaw} />
                    </p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#6b7896]">
                      <span>
                        該当ページ: p.{opinion.pageStart}-{opinion.pageEnd}
                      </span>
                      <a
                        href={`${courtCase.pdfUrl}#page=${opinion.pageStart}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-recourt-brandblue underline"
                      >
                        PDFを開く
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* AI ガイド読解 + AI 対話（再議論） */}
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <CaseGuidePanel
            courtCase={courtCase}
            judgeId={focusJudgeId}
            section={section}
            depth={depth}
            onSectionChange={setSection}
            onDepthChange={setDepth}
            onAskAboutLaw={handleAskAboutLaw}
          />

          <CaseChatPanel
            courtCase={courtCase}
            judgeId={focusJudgeId}
            section={section}
            depth={depth}
            reDiscussion={reDiscussion}
            draftQuestion={draftQuestion}
            onClearReDiscussion={() => setReDiscussion(null)}
            onAskAboutLaw={handleAskAboutLaw}
          />
        </div>

        {/* 端末内メモ */}
        <div className="rounded-2xl border border-[#dce4f2] bg-[#fafcff] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`local-memo-${memoStorageKey}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#24345c]"
            >
              <NotebookPen className="h-4 w-4 text-recourt-brandblue" aria-hidden="true" />
              端末内メモ（このブラウザだけに保存されます · サーバーへ送信されません）
            </label>
            {savedAt ? (
              <span className="text-[11px] text-[#6b7896]">保存済み {savedAt}</span>
            ) : null}
          </div>
          <textarea
            id={`local-memo-${memoStorageKey}`}
            rows={2}
            value={memo}
            onChange={(event) => updateMemo(event.target.value)}
            placeholder="読みながら気づいたことや、あとで確かめたい疑問を自由に書き留められます。"
            className="mt-2.5 w-full rounded-xl border border-[#d6e0f2] bg-white p-3 text-xs leading-relaxed text-[#18233d] outline-none placeholder:text-[#8895b3] focus:border-recourt-brandblue focus:ring-2 focus:ring-[#dce5ff]"
          />
        </div>
      </section>

      {/* STEP 02: 意見を募る */}
      <OpinionForm
        caseId={courtCase.id}
        judgeId={focusJudgeId}
        edition={courtCase.edition}
        onSubmitted={(point) => {
          setMyRequestIds((prev) =>
            prev.includes(point.requestId) ? prev : [...prev, point.requestId],
          );
          setActiveStep("plot");
        }}
      />

      {/* STEP 03 & 04: プロットする & 再議論する */}
      <OpinionPlotView
        caseId={courtCase.id}
        judgeId={focusJudgeId}
        edition={courtCase.edition}
        myRequestIds={myRequestIds}
        onStartReDiscussion={handleStartReDiscussion}
      />
    </div>
  );
}
