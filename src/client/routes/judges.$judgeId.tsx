import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Filter, Scale } from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import CaseLoopWorkspace from "@/client/features/reading/CaseLoopWorkspace";
import { trackLandingOnce } from "@/client/lib/metrics";
import { caseDetailQueryOptions, judgeDetailQueryOptions } from "@/client/lib/queries";
import { OPINION_KIND_LABELS, type OpinionKind } from "@/shared/domain/judge";

interface JudgePageSearch {
  caseId: string | undefined;
}

export const Route = createFileRoute("/judges/$judgeId")({
  validateSearch: (search: Record<string, unknown>): JudgePageSearch => ({
    caseId:
      typeof search.caseId === "string" && search.caseId.length > 0 && search.caseId.length <= 100
        ? search.caseId
        : undefined,
  }),
  component: JudgeDetailPage,
});

function JudgeDetailPage() {
  const { judgeId } = Route.useParams();
  const { caseId } = Route.useSearch();
  const navigate = Route.useNavigate();

  const [opinionFilter, setOpinionFilter] = useState<OpinionKind | "">("");

  useEffect(() => {
    trackLandingOnce({ judgeId, ...(caseId ? { caseId } : {}) });
  }, [judgeId, caseId]);

  const judgeQuery = useQuery(judgeDetailQueryOptions(judgeId));

  const filteredCases = useMemo(() => {
    const cases = judgeQuery.data?.cases ?? [];
    if (!opinionFilter) return cases;
    return cases.filter((item) => item.opinionKind === opinionFilter);
  }, [judgeQuery.data?.cases, opinionFilter]);

  const activeCaseId = useMemo(() => {
    const cases = judgeQuery.data?.cases ?? [];
    if (caseId && cases.some((c) => c.caseId === caseId)) {
      return caseId;
    }
    return filteredCases[0]?.caseId ?? cases[0]?.caseId;
  }, [caseId, filteredCases, judgeQuery.data?.cases]);

  const caseDetailQuery = useQuery({
    ...caseDetailQueryOptions(activeCaseId ?? ""),
    enabled: Boolean(activeCaseId),
  });

  if (judgeQuery.isPending) {
    return (
      <main className="mx-auto max-w-[1160px] px-5 py-10">
        <div className="h-40 animate-pulse rounded-2xl bg-[#f4f7ff]" />
      </main>
    );
  }

  if (judgeQuery.isError || !judgeQuery.data) {
    return (
      <main className="mx-auto max-w-[1160px] px-5 py-20 text-center">
        <h1 className="text-xl font-bold text-[#18233d]">
          この裁判官の公開資料が見つかりませんでした。
        </h1>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-recourt-brandblue underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          裁判官の一覧へ戻る
        </Link>
      </main>
    );
  }

  const { judge, cases } = judgeQuery.data;

  return (
    <main className="bg-[#f7f9ff] px-5 py-8">
      <div className="mx-auto max-w-[1160px] space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4a597a] hover:text-recourt-brandblue"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          裁判官から探すへ戻る
        </Link>

        {/* 裁判官プロフィール */}
        <section className="rounded-2xl border border-[#dce4f2] bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#657391]">{judge.reading}</p>
              <h1 className="mt-1 text-2xl font-bold text-[#18233d] sm:text-3xl">{judge.name}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-[1.8] text-[#4e5c7d]">{judge.bio}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eef2ff] px-3 py-1 text-xs font-semibold text-recourt-brandblue">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                {judge.courtName}
              </span>
              <span className="rounded-full border border-[#dce4f2] bg-[#fafcff] px-3 py-1 text-xs text-[#4a597a]">
                関与判例 {cases.length}件 · 個別意見 {judge.individualOpinionCount}件
              </span>
            </div>
          </div>

          {/* 関与判例セレクタ */}
          <div className="mt-6 border-t border-[#e8edf6] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-bold text-[#24345c]">関与した判例を選ぶ</h2>
              <label className="inline-flex items-center gap-2 text-xs text-[#5c6a88]">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>意見の種別:</span>
                <select
                  value={opinionFilter}
                  onChange={(event) => setOpinionFilter(event.target.value as OpinionKind | "")}
                  className="rounded-lg border border-[#cfd9f0] bg-white px-2.5 py-1 text-xs text-[#18233d]"
                >
                  <option value="">すべて表示</option>
                  {Object.entries(OPINION_KIND_LABELS).map(([kind, label]) => (
                    <option key={kind} value={kind}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {filteredCases.map((entry) => {
                const selected = entry.caseId === activeCaseId;
                return (
                  <button
                    key={entry.caseId}
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    onClick={() => {
                      void navigate({
                        search: { caseId: entry.caseId },
                        resetScroll: false,
                      });
                    }}
                    className={`rounded-xl border p-4 text-left ${
                      selected
                        ? "border-recourt-brandblue bg-[#f2f5ff] shadow-xs"
                        : "border-[#e4eaf4] bg-[#fbfcff] hover:border-[#9eb1e3] hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#637194]">
                      <span>{entry.decisionDate}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-recourt-brandblue">
                        {OPINION_KIND_LABELS[entry.opinionKind].replace("（多数意見）", "")}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-[#18233d]">{entry.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5c6a88]">
                      {entry.opinionSummary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 選択した判例の4ステップ循環ワークスペース */}
        {caseDetailQuery.isPending ? (
          <div className="h-96 animate-pulse rounded-2xl bg-white" />
        ) : caseDetailQuery.data ? (
          <CaseLoopWorkspace
            key={`${judge.id}:${caseDetailQuery.data.id}`}
            courtCase={caseDetailQuery.data}
            focusJudgeId={judge.id}
          />
        ) : null}
      </div>
    </main>
  );
}
