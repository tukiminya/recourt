import { ArrowRight, RotateCcw } from "lucide-react";

export type LoopStepId = "understand" | "gather" | "plot" | "rediscuss";

const STEPS: ReadonlyArray<{
  readonly id: LoopStepId;
  readonly number: string;
  readonly title: string;
  readonly subtitle: string;
}> = [
  {
    id: "understand",
    number: "01",
    title: "理解する",
    subtitle: "判例・個別意見・法令を把握",
  },
  {
    id: "gather",
    number: "02",
    title: "意見を募る",
    subtitle: "重視した論点・理由を匿名共有",
  },
  {
    id: "plot",
    number: "03",
    title: "プロットする",
    subtitle: "意見の広がりと論点分布を可視化",
  },
  {
    id: "rediscuss",
    number: "04",
    title: "再議論する",
    subtitle: "分布を起点に次の理解・議論へ",
  },
];

export default function LoopStepper({
  activeStep,
  onSelectStep,
  hasReDiscussion,
}: {
  readonly activeStep: LoopStepId;
  readonly onSelectStep: (step: LoopStepId) => void;
  readonly hasReDiscussion?: boolean;
}) {
  return (
    <section
      aria-label="4ステップ循環フロー"
      className="rounded-2xl border border-[#dce4f2] bg-white p-4 shadow-[0_2px_10px_rgba(0,9,103,0.04)] sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-recourt-brandblue px-3 py-1 text-[11px] font-semibold tracking-wide text-white">
          基本フロー · 4ステップの循環
        </span>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4a597a]">
          <RotateCcw className="h-3.5 w-3.5 text-recourt-brandblue" aria-hidden="true" />
          プロットされた意見を起点に、再び理解・議論へ循環する
          {hasReDiscussion ? (
            <span className="ml-1 rounded-full bg-[#e8eeff] px-2 py-0.5 text-[10px] font-semibold text-recourt-brandblue">
              再議論中
            </span>
          ) : null}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        {STEPS.map((step, index) => {
          const isActive = activeStep === step.id;
          return (
            <div key={step.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectStep(step.id)}
                className={`flex-1 rounded-xl border p-3 text-left ${
                  isActive
                    ? "border-recourt-brandblue bg-[#f2f5ff] shadow-[0_2px_8px_rgba(0,9,103,0.08)]"
                    : "border-[#e4eaf4] bg-[#fbfcff] hover:border-[#b9c8ea] hover:bg-white"
                }`}
              >
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-xs font-bold ${
                      isActive ? "text-recourt-brandblue" : "text-[#7180a3]"
                    }`}
                  >
                    {step.number}
                  </span>
                  <span className="text-sm font-semibold text-[#18233d]">{step.title}</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#5c6a88]">{step.subtitle}</p>
              </button>
              {index < STEPS.length - 1 ? (
                <ArrowRight
                  className="hidden h-4 w-4 shrink-0 text-[#9aa8c7] sm:block"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
