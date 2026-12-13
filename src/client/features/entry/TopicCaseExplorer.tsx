import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Calendar, Search, Tag } from "lucide-react";
import LawAwareText from "@/client/components/LawAwareText";
import { casesQueryOptions, topicsQueryOptions } from "@/client/lib/queries";
import { OPINION_KIND_LABELS } from "@/shared/domain/judge";

export default function TopicCaseExplorer({
  selectedTopics,
  searchQuery,
  onTopicsChange,
  onSearchQueryChange,
}: {
  readonly selectedTopics: ReadonlyArray<string>;
  readonly searchQuery: string;
  readonly onTopicsChange: (nextTopics: ReadonlyArray<string>) => void;
  readonly onSearchQueryChange: (nextQuery: string) => void;
}) {
  const topicsQuery = useQuery(topicsQueryOptions());
  const casesQuery = useQuery(casesQueryOptions(selectedTopics, searchQuery));

  const toggleTopic = (topicId: string) => {
    if (selectedTopics.includes(topicId)) {
      onTopicsChange(selectedTopics.filter((id) => id !== topicId));
    } else {
      onTopicsChange([...selectedTopics, topicId]);
    }
  };

  return (
    <section aria-labelledby="topic-explorer-heading" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="topic-explorer-heading" className="text-xl font-bold text-[#18233d]">
            判決トピックから探す
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#536183]">
            関心のあるテーマを複数選んで判例を絞り込み、AI 読解・法令確認・意見プロットへ進めます。
          </p>
        </div>

        <label className="relative block w-full sm:w-80">
          <span className="sr-only">キーワードで判例を検索</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#73809e]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="キーワード・法令名・事件番号で検索"
            className="h-10 w-full rounded-xl border border-[#cfd9f0] bg-white pl-9 pr-3 text-sm text-[#18233d] outline-none placeholder:text-[#8693b0] focus:border-recourt-brandblue focus:ring-2 focus:ring-[#dce5ff]"
          />
        </label>
      </div>

      {/* トピックチップ一覧 */}
      <div className="rounded-2xl border border-[#e4eaf4] bg-[#f8fafe] p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#314166]">
            <Tag className="h-3.5 w-3.5 text-recourt-brandblue" aria-hidden="true" />
            話題で絞り込む（複数選択・OR検索）
          </span>
          {selectedTopics.length > 0 ? (
            <button
              type="button"
              onClick={() => onTopicsChange([])}
              className="text-xs font-medium text-recourt-brandblue underline underline-offset-2"
            >
              選択をクリア
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {(topicsQuery.data ?? []).map((topic) => {
            const active = selectedTopics.includes(topic.id);
            return (
              <button
                key={topic.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleTopic(topic.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                  active
                    ? "border-recourt-brandblue bg-recourt-brandblue text-white shadow-sm"
                    : "border-[#cfd9f0] bg-white text-[#2a395c] hover:border-recourt-brandblue hover:text-recourt-brandblue"
                }`}
              >
                <span>{topic.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-[#eef2ff] text-[#4b5b82]"
                  }`}
                >
                  {topic.caseCount}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 判例リスト */}
      {casesQuery.isPending ? (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-36 animate-pulse rounded-2xl border border-[#e4eaf4] bg-[#f7f9ff]"
            />
          ))}
        </div>
      ) : casesQuery.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          判例一覧を取得できませんでした。
        </div>
      ) : (casesQuery.data ?? []).length === 0 ? (
        <p className="rounded-xl border border-[#e4eaf4] bg-[#f8fafe] p-6 text-center text-sm text-[#5c6a88]">
          条件に一致する判例が見つかりませんでした。トピックやキーワードを変えてお試しください。
        </p>
      ) : (
        <div className="space-y-4">
          {(casesQuery.data ?? []).map((courtCase) => (
            <article
              key={courtCase.id}
              className="rounded-2xl border border-[#dce4f2] bg-white p-5 shadow-[0_2px_10px_rgba(0,9,103,0.03)] hover:border-[#9eb1e3]"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#657391]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {courtCase.decisionDate}
                </span>
                <span>·</span>
                <span>{courtCase.courtName}</span>
                <span>·</span>
                <span>{courtCase.caseNumber}</span>
              </div>

              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg font-bold text-[#18233d]">
                    <Link
                      to="/cases/$caseId"
                      params={{ caseId: courtCase.id }}
                      search={{ topics: selectedTopics.join(","), judgeId: undefined }}
                      className="hover:text-recourt-brandblue hover:underline"
                    >
                      {courtCase.title}
                    </Link>
                  </h3>
                  <p className="mt-1 text-sm font-medium text-recourt-brandblue">
                    問い: {courtCase.question}
                  </p>
                  <p className="mt-2 text-xs leading-[1.8] text-[#4e5c7d]">
                    <LawAwareText text={courtCase.summary} />
                  </p>
                </div>

                <Link
                  to="/cases/$caseId"
                  params={{ caseId: courtCase.id }}
                  search={{ topics: selectedTopics.join(","), judgeId: undefined }}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-recourt-brandblue px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#16249a]"
                >
                  読んで議論する
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#edf1f8] pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {courtCase.topics.map((topic) => (
                    <span
                      key={topic.id}
                      className="rounded-md bg-[#f1f4fc] px-2 py-0.5 text-[11px] font-medium text-[#3b4b72]"
                    >
                      #{topic.label}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5c6a88]">
                  <span>関与裁判官:</span>
                  {courtCase.judges.map((judge) => (
                    <Link
                      key={judge.id}
                      to="/judges/$judgeId"
                      params={{ judgeId: judge.id }}
                      search={{ caseId: courtCase.id }}
                      className="rounded-full border border-[#dce4f2] bg-white px-2.5 py-0.5 font-medium text-[#24345c] hover:border-recourt-brandblue hover:text-recourt-brandblue"
                    >
                      {judge.name}（
                      {OPINION_KIND_LABELS[judge.opinionKind].replace("（多数意見）", "")}）
                    </Link>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
