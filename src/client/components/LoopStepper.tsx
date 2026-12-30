import { ArrowRight } from "lucide-react";

export type LoopStepId = "understand" | "gather" | "plot";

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
    subtitle: "判例・個別意見・原文資料を確認",
  },
  {
    id: "gather",
    number: "02",
    title: "意見を募る",
    subtitle: "重視した論点・理由を匿名送信",
  },
  {
    id: "plot",
    number: "03",
    title: "プロット・分布",
    subtitle: "意見の広がりと論点分布を可視化",
  },
];

export default function LoopStepper({
  activeStep,
  onSelectStep,
}: {
  readonly activeStep: LoopStepId;
  readonly onSelectStep: (step: LoopStepId) => void;
}) {
  return (
    <section
      aria-label="基本フロー"
      className="rounded-2xl border border-[#dce4f2] bg-white p-4 shadow-[0_2px_10px_rgba(0,9,103,0.04)] sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-recourt-brandblue px-3 py-1 text-[11px] font-semibold tracking-wide text-white">
          基本フロー · 3ステップ
        </span>
        <span className="text-[11px] font-medium text-[#4a597a]">
          資料を確認して論点を選ぶと、意見分布に反映されます
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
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
