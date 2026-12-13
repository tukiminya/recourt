import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Scale, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { judgesQueryOptions } from "@/client/lib/queries";

export default function JudgeExplorer() {
  const query = useQuery(judgesQueryOptions());
  const [keyword, setKeyword] = useState("");

  const filtered = useMemo(() => {
    const judges = query.data ?? [];
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return judges;
    return judges.filter(
      (judge) =>
        judge.name.toLowerCase().includes(normalized) ||
        judge.reading.toLowerCase().includes(normalized) ||
        judge.bio.toLowerCase().includes(normalized),
    );
  }, [keyword, query.data]);

  return (
    <section aria-labelledby="judge-explorer-heading" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="judge-explorer-heading" className="text-xl font-bold text-[#18233d]">
            裁判官から探す
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#536183]">
            裁判官ごとに関与した判例と法廷意見・補足意見・反対意見をたどり、判断の背景を確かめられます。
          </p>
        </div>

        <label className="relative block w-full sm:w-72">
          <span className="sr-only">裁判官名で絞り込む</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#73809e]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="裁判官名・よみがなで絞り込む"
            className="h-10 w-full rounded-xl border border-[#cfd9f0] bg-white pl-9 pr-3 text-sm text-[#18233d] outline-none placeholder:text-[#8693b0] focus:border-recourt-brandblue focus:ring-2 focus:ring-[#dce5ff]"
          />
        </label>
      </div>

      {query.isPending ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-2xl border border-[#e4eaf4] bg-[#f7f9ff]"
            />
          ))}
        </div>
      ) : query.isError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          裁判官一覧を取得できませんでした。
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-xl border border-[#e4eaf4] bg-[#f8fafe] p-6 text-center text-sm text-[#5c6a88]">
          条件に一致する裁判官が見つかりませんでした。
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {filtered.map((judge) => (
            <Link
              key={judge.id}
              to="/judges/$judgeId"
              params={{ judgeId: judge.id }}
              search={{ caseId: undefined }}
              className="group flex flex-col justify-between rounded-2xl border border-[#dce4f2] bg-white p-5 shadow-[0_2px_10px_rgba(0,9,103,0.03)] hover:-translate-y-0.5 hover:border-recourt-brandblue hover:shadow-[0_10px_28px_rgba(0,9,103,0.1)]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#657391]">{judge.reading}</p>
                    <h3 className="mt-0.5 text-lg font-bold text-[#18233d] group-hover:text-recourt-brandblue">
                      {judge.name}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f0f4ff] px-2.5 py-1 text-[11px] font-medium text-recourt-brandblue">
                    <Scale className="h-3 w-3" aria-hidden="true" />
                    {judge.courtName}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-[1.8] text-[#4e5c7d]">{judge.bio}</p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-[#edf1f8] pt-3.5 text-xs">
                <div className="flex items-center gap-3 text-[#536183]">
                  <span>関与判例 {judge.caseCount}件</span>
                  <span>個別意見 {judge.individualOpinionCount}件</span>
                </div>
                <span className="inline-flex items-center gap-1 font-semibold text-recourt-brandblue">
                  たどる
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
