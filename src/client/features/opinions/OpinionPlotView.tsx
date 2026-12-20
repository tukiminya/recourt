import { useQuery } from "@tanstack/react-query";
import { Compass, MessageSquareQuote, RotateCcw } from "lucide-react";
import { useState } from "react";
import { opinionPlotQueryOptions } from "@/client/lib/queries";
import { type OpinionPoint, REASON_LABEL_MAP, REASON_OPTIONS } from "@/shared/domain/opinion";
import type { ReDiscussionContext } from "@/shared/domain/reading";

const SVG_WIDTH = 560;
const SVG_HEIGHT = 360;
const PAD_X = 56;
const PAD_Y = 44;

const toSvgX = (plotX: number) => PAD_X + ((plotX + 1) / 2) * (SVG_WIDTH - PAD_X * 2);

const toSvgY = (plotY: number) => PAD_Y + ((1 - plotY) / 2) * (SVG_HEIGHT - PAD_Y * 2);

export default function OpinionPlotView({
  caseId,
  judgeId,
  edition,
  myRequestIds,
  onStartReDiscussion,
}: {
  readonly caseId: string;
  readonly judgeId?: string | undefined;
  readonly edition: string;
  readonly myRequestIds: ReadonlyArray<string>;
  readonly onStartReDiscussion?: ((context: ReDiscussionContext) => void) | undefined;
}) {
  const [scope, setScope] = useState<"scoped" | "all">(judgeId ? "scoped" : "all");
  const activeJudgeId = scope === "scoped" ? judgeId : undefined;
  const query = useQuery(opinionPlotQueryOptions(caseId, activeJudgeId, edition));
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const summary = query.data;
  const points = summary?.points ?? [];
  const selectedPoint: OpinionPoint | null =
    points.find((item) => item.requestId === selectedPointId) ?? points[0] ?? null;

  const triggerReDiscussion = (point: OpinionPoint) => {
    onStartReDiscussion?.({
      clusterLabel: point.clusterLabel,
      reasonIds: point.reasons,
      memo: point.memo,
      plotX: point.plotX,
      plotY: point.plotY,
    });
  };

  return (
    <section
      id="step-plot"
      aria-labelledby="opinion-plot-heading"
      className="rounded-2xl border border-[#dce4f2] bg-white p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-[#eef2ff] px-2 py-0.5 text-xs font-bold text-recourt-brandblue">
              {onStartReDiscussion ? "STEP 03 · 04" : "STEP 03"}
            </span>
            <h2 id="opinion-plot-heading" className="text-lg font-bold text-[#18233d]">
              {onStartReDiscussion ? "プロットする ＆ 再議論する" : "プロット・分布を見る"}
            </h2>
          </div>
          <p className="mt-1.5 text-xs leading-[1.8] text-[#5c6a88]">
            {onStartReDiscussion
              ? "スコア化ではなく、意見の広がりと論点の分布として可視化しています。気になる点を選び、その視点を起点に STEP 01 の AI 対話・再検討へ循環できます。"
              : "スコア化ではなく、意見の広がりと論点の分布として可視化しています。気になる点を選んで他の読者の視点を確認できます。"}
          </p>
        </div>

        {judgeId ? (
          <div className="inline-flex rounded-lg border border-[#d6e0f2] bg-[#f7f9ff] p-1 text-xs">
            <button
              type="button"
              onClick={() => setScope("scoped")}
              className={`rounded-md px-3 py-1 font-medium ${
                scope === "scoped" ? "bg-recourt-brandblue text-white" : "text-[#4a597a]"
              }`}
            >
              この裁判官の資料
            </button>
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`rounded-md px-3 py-1 font-medium ${
                scope === "all" ? "bg-recourt-brandblue text-white" : "text-[#4a597a]"
              }`}
            >
              この判例全体
            </button>
          </div>
        ) : null}
      </div>

      {query.isPending ? (
        <div className="mt-5 h-72 animate-pulse rounded-xl bg-[#f7f9ff]" />
      ) : query.isError ? (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800"
        >
          意見プロットを取得できませんでした。
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="ml-2 font-semibold underline"
          >
            再読み込み
          </button>
        </div>
      ) : summary ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          {/* 2D 散布図プロット */}
          <div className="rounded-xl border border-[#e4eaf4] bg-[#fbfcff] p-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#5c6a88]">
              <span className="inline-flex items-center gap-1 font-medium text-[#24345c]">
                <Compass className="h-3.5 w-3.5 text-recourt-brandblue" aria-hidden="true" />
                {summary.total > points.length
                  ? `意見の広がりマップ（全${summary.total}件集計 · 最新${points.length}件表示）`
                  : `意見の広がりマップ（${summary.total}件）`}
              </span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-recourt-brandblue" />
                  読者の視点
                </span>
                {myRequestIds.length > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-amber-200" />
                    あなたの投稿
                  </span>
                ) : null}
              </div>
            </div>

            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="h-auto w-full select-none rounded-lg bg-white"
              role="img"
              aria-label={`集まった意見の2次元プロット（全${summary.total}件）`}
            >
              {/* 背景グリッド枠 */}
              <rect
                x={PAD_X}
                y={PAD_Y}
                width={SVG_WIDTH - PAD_X * 2}
                height={SVG_HEIGHT - PAD_Y * 2}
                rx={12}
                fill="#f8faff"
                stroke="#dce4f2"
              />

              {/* 中央軸 */}
              <line
                x1={PAD_X}
                y1={SVG_HEIGHT / 2}
                x2={SVG_WIDTH - PAD_X}
                y2={SVG_HEIGHT / 2}
                stroke="#cfd9f0"
                strokeDasharray="4 4"
              />
              <line
                x1={SVG_WIDTH / 2}
                y1={PAD_Y}
                x2={SVG_WIDTH / 2}
                y2={SVG_HEIGHT - PAD_Y}
                stroke="#cfd9f0"
                strokeDasharray="4 4"
              />

              {/* 軸ラベル */}
              <text
                x={SVG_WIDTH / 2}
                y={22}
                textAnchor="middle"
                fill="#4a597a"
                fontSize="11"
                fontWeight="600"
              >
                ▲ {summary.axisY.positive}
              </text>
              <text
                x={SVG_WIDTH / 2}
                y={SVG_HEIGHT - 14}
                textAnchor="middle"
                fill="#4a597a"
                fontSize="11"
                fontWeight="600"
              >
                ▼ {summary.axisY.negative}
              </text>
              <text
                x={PAD_X + 6}
                y={SVG_HEIGHT / 2 - 8}
                textAnchor="start"
                fill="#6a7899"
                fontSize="10"
              >
                ◀ {summary.axisX.negative}
              </text>
              <text
                x={SVG_WIDTH - PAD_X - 6}
                y={SVG_HEIGHT / 2 - 8}
                textAnchor="end"
                fill="#6a7899"
                fontSize="10"
              >
                {summary.axisX.positive} ▶
              </text>

              {/* 空状態 */}
              {points.length === 0 ? (
                <text
                  x={SVG_WIDTH / 2}
                  y={SVG_HEIGHT / 2 + 24}
                  textAnchor="middle"
                  fill="#7a87a6"
                  fontSize="12"
                >
                  まだ投稿がありません。STEP 02 から最初の視点をプロットできます。
                </text>
              ) : null}

              {/* 意見プロット点 */}
              {points.map((point) => {
                const cx = toSvgX(point.plotX);
                const cy = toSvgY(point.plotY);
                const isMine = myRequestIds.includes(point.requestId);
                const isSelected = selectedPoint?.requestId === point.requestId;

                return (
                  <g
                    key={point.requestId}
                    onClick={() => setSelectedPointId(point.requestId)}
                    className="cursor-pointer"
                  >
                    {isSelected ? (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={15}
                        fill={isMine ? "rgba(245, 158, 11, 0.22)" : "rgba(0, 9, 103, 0.14)"}
                      />
                    ) : null}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 8 : 6.5}
                      fill={isMine ? "#d97706" : "#000967"}
                      stroke="#ffffff"
                      strokeWidth={2}
                    />
                    <title>
                      {point.clusterLabel}
                      {point.memo ? ` — ${point.memo}` : ""}
                    </title>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* 右カラム: 選択した意見からの再議論 + 論点分布 */}
          <div className="flex flex-col justify-between gap-5">
            {/* Step 04 再議論カード */}
            <div
              id="step-rediscuss"
              className="rounded-xl border border-[#cfd9f0] bg-[#f5f8ff] p-4"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-recourt-brandblue">
                <MessageSquareQuote className="h-4 w-4" aria-hidden="true" />
                {onStartReDiscussion ? "STEP 04 · 選んだ意見から再議論する" : "選んだ視点の詳細"}
              </div>

              {selectedPoint ? (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-recourt-brandblue px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {selectedPoint.clusterLabel}
                    </span>
                    {myRequestIds.includes(selectedPoint.requestId) ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        あなたの投稿
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {selectedPoint.reasons.map((reasonId) => (
                      <span
                        key={reasonId}
                        className="rounded-md border border-[#cfd9f0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#2a395c]"
                      >
                        {REASON_LABEL_MAP[reasonId]}
                      </span>
                    ))}
                  </div>

                  {selectedPoint.memo ? (
                    <blockquote className="rounded-lg bg-white p-3 text-xs leading-relaxed text-[#24345c] shadow-xs">
                      「{selectedPoint.memo}」
                    </blockquote>
                  ) : (
                    <p className="text-xs text-[#5c6a88]">
                      選択された論点の組み合わせから配置された匿名視点です。
                    </p>
                  )}

                  {onStartReDiscussion ? (
                    <button
                      type="button"
                      onClick={() => triggerReDiscussion(selectedPoint)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-recourt-brandblue px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#16249a]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      この視点を起点に AI と再議論する（STEP 01 へ戻る）
                    </button>
                  ) : null}
                </div>
              ) : (
                <p className="mt-2.5 text-xs leading-relaxed text-[#5c6a88]">
                  {onStartReDiscussion
                    ? "意見がプロットされると、ここから他者や自分の視点を選び、対照的な論点や条文を踏まえて AI と再議論できます。"
                    : "意見がプロットされると、ここから他者や自分の視点を選んで論点と視点メモを確認できます。"}
                </p>
              )}
            </div>

            {/* 論点分布バー */}
            <div className="rounded-xl border border-[#e4eaf4] bg-white p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#24345c]">
                <span>重視された論点の分布</span>
                <span className="font-normal text-[#6b7896]">複数選択あり · {summary.total}件</span>
              </div>
              <ul className="mt-3 space-y-2.5">
                {REASON_OPTIONS.map((option) => {
                  const count =
                    summary.reasonCounts.find((item) => item.id === option.id)?.count ?? 0;
                  const pct = summary.total > 0 ? Math.min(100, (count / summary.total) * 100) : 0;
                  return (
                    <li key={option.id}>
                      <div className="flex items-center justify-between text-[11px] text-[#4e5c7d]">
                        <span>{option.label}</span>
                        <span className="font-medium">{count}件</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#edf1f8]">
                        <div
                          className="h-full rounded-full bg-[#3f57b4]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
