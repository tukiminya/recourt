import { createFileRoute } from "@tanstack/react-router";
import { Scale } from "lucide-react";
import { useEffect } from "react";
import JudgeExplorer from "@/client/features/entry/JudgeExplorer";
import { trackLandingOnce } from "@/client/lib/metrics";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  useEffect(() => {
    trackLandingOnce({});
  }, []);

  return (
    <main>
      {/* ヒーロー */}
      <section className="border-b border-[#e4eaf4] bg-gradient-to-b from-[#f4f7ff] to-white px-5 py-10 sm:py-14">
        <div className="mx-auto max-w-[1160px]">
          <div className="inline-flex items-center gap-2 rounded-full bg-recourt-brandblue px-3.5 py-1 text-[11px] font-semibold text-white">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            裁判官 → 版固定資料 → 匿名論点送信 → 分布
          </div>

          <h1 className="mt-4 max-w-3xl text-2xl font-bold tracking-tight text-[#121c38] sm:text-4xl">
            裁判や裁判官の判断をたどり、
            <br className="hidden sm:inline" />
            多様な視点の広がりから考え直す
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-[1.9] text-[#4b597a]">
            関与した判例・個別意見・原文資料を自分のペースで確認し、重視した論点を匿名で送信。
            集まった意見の広がりをプロットと分布で眺められます。
          </p>
        </div>
      </section>

      {/* 裁判官から探す */}
      <div className="mx-auto max-w-[1160px] px-5 py-10">
        <JudgeExplorer />
      </div>
    </main>
  );
}
