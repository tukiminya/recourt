import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw, Scale, Tags } from "lucide-react";
import JudgeExplorer from "@/client/features/entry/JudgeExplorer";
import TopicCaseExplorer from "@/client/features/entry/TopicCaseExplorer";

interface HomeSearch {
  view: "judges" | "topics";
  topics: string;
  q: string;
}

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): HomeSearch => {
    const topics = typeof search.topics === "string" ? search.topics.slice(0, 600) : "";
    const q = typeof search.q === "string" ? search.q.slice(0, 200) : "";
    const view =
      search.view === "topics" || topics.length > 0 || q.length > 0 ? "topics" : "judges";
    return { view, topics, q };
  },
  component: HomePage,
});

function HomePage() {
  const { view, topics, q } = Route.useSearch();
  const navigate = Route.useNavigate();

  const selectedTopics = topics
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return (
    <main>
      {/* ヒーロー & 2入口選択 */}
      <section className="border-b border-[#e4eaf4] bg-gradient-to-b from-[#f4f7ff] to-white px-5 py-10 sm:py-14">
        <div className="mx-auto max-w-[1160px]">
          <div className="inline-flex items-center gap-2 rounded-full bg-recourt-brandblue px-3.5 py-1 text-[11px] font-semibold text-white">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            理解する → 意見を募る → プロットする → 再議論する
          </div>

          <h1 className="mt-4 max-w-3xl text-2xl font-bold tracking-tight text-[#121c38] sm:text-4xl">
            裁判や裁判官の判断をたどり、
            <br className="hidden sm:inline" />
            多様な視点の広がりから考え直す
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-[1.9] text-[#4b597a]">
            関与した判例・個別意見・e-Gov
            法令の条文を自分のペースで理解し、重視した論点を匿名でプロット。
            集まった意見の分布を起点に、何度でも再議論へ循環できます。
          </p>

          {/* 入口選択カード */}
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                void navigate({
                  search: { view: "judges", topics: "", q: "" },
                  replace: true,
                });
              }}
              aria-pressed={view === "judges"}
              className={`flex items-start gap-4 rounded-2xl border p-4 text-left ${
                view === "judges"
                  ? "border-recourt-brandblue bg-white shadow-[0_6px_22px_rgba(0,9,103,0.1)] ring-1 ring-recourt-brandblue"
                  : "border-[#dce4f2] bg-white/80 hover:border-[#9eb1e3] hover:bg-white"
              }`}
            >
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  view === "judges"
                    ? "bg-recourt-brandblue text-white"
                    : "bg-[#eef2ff] text-recourt-brandblue"
                }`}
              >
                <Scale className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#18233d]">裁判官から探す</p>
                <p className="mt-1 text-xs leading-relaxed text-[#5c6a88]">
                  裁判官ごとの関与判例や、多数意見・補足意見・反対意見の違いから判断の背景をたどる。
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                void navigate({
                  search: { view: "topics", topics, q },
                  replace: true,
                });
              }}
              aria-pressed={view === "topics"}
              className={`flex items-start gap-4 rounded-2xl border p-4 text-left ${
                view === "topics"
                  ? "border-recourt-brandblue bg-white shadow-[0_6px_22px_rgba(0,9,103,0.1)] ring-1 ring-recourt-brandblue"
                  : "border-[#dce4f2] bg-white/80 hover:border-[#9eb1e3] hover:bg-white"
              }`}
            >
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  view === "topics"
                    ? "bg-recourt-brandblue text-white"
                    : "bg-[#eef2ff] text-recourt-brandblue"
                }`}
              >
                <Tags className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[#18233d]">判決トピックから探す</p>
                <p className="mt-1 text-xs leading-relaxed text-[#5c6a88]">
                  「結婚」「身体と権利」「国民審査」などの話題やキーワードから関心のある裁判を探す。
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 選択された入口のコンテンツ */}
      <div className="mx-auto max-w-[1160px] px-5 py-10">
        {view === "judges" ? (
          <JudgeExplorer />
        ) : (
          <TopicCaseExplorer
            selectedTopics={selectedTopics}
            searchQuery={q}
            onTopicsChange={(nextTopics) => {
              void navigate({
                search: { view: "topics", topics: nextTopics.join(","), q },
                replace: true,
              });
            }}
            onSearchQueryChange={(nextQuery) => {
              void navigate({
                search: { view: "topics", topics, q: nextQuery },
                replace: true,
              });
            }}
          />
        )}
      </div>
    </main>
  );
}
