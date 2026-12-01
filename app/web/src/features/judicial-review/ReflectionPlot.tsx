import { useEffect, useState } from "react";
import { reviewEditions } from "@recourt/api/review-catalog";
import { reviewReasons } from "@recourt/types";
import { readReflection, reflectionKey, type ReasonSelection } from "./reflection-storage";

type Answer = { key: string; caseId: string; reasons: ReasonSelection };

function readAnswers(): Answer[] {
  return reviewEditions.flatMap((catalog) =>
    catalog.cases.flatMap((courtCase) =>
      courtCase.opinions.flatMap(({ judgeId }) => {
        const key = reflectionKey(catalog.version, judgeId, courtCase.id);
        try {
          const draft = readReflection(key);
          const reasons = draft?.submission?.reasons ?? draft?.reasons;
          return reasons?.length ? [{ key, caseId: courtCase.id, reasons }] : [];
        } catch {
          return [];
        }
      }),
    ),
  );
}

function summarizeAnswers(answers: Answer[]) {
  const byCase = new Map<string, Set<ReasonSelection[number]>>();
  for (const { caseId, reasons } of answers) {
    if (reasons.length === 0) continue;
    const selected = byCase.get(caseId) ?? new Set<ReasonSelection[number]>();
    for (const reason of reasons) selected.add(reason);
    byCase.set(caseId, selected);
  }
  return {
    total: byCase.size,
    rows: reviewReasons.map((reason) => ({
      ...reason,
      count: [...byCase.values()].filter((selected) => selected.has(reason.id)).length,
    })),
  };
}

export default function ReflectionPlot({ current }: { current?: Answer }) {
  const [storedAnswers, setStoredAnswers] = useState<Answer[] | null>(null);
  useEffect(() => {
    const refresh = () => setStoredAnswers(readAnswers());
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  if (!storedAnswers) return null;
  const answers = current
    ? [...storedAnswers.filter(({ key }) => key !== current.key), current]
    : storedAnswers;
  const { total, rows } = summarizeAnswers(answers);
  if (total === 0) {
    return (
      <p className="mt-4 text-sm leading-relaxed text-[#536183]">
        {current
          ? "重視した論点を選ぶと、ここにグラフが表示されます。"
          : "裁判官の資料を読んで、重視した論点をこの端末に保存するとグラフが表示されます。"}
      </p>
    );
  }

  return (
    <figure className="mt-4">
      <figcaption className="text-xs leading-relaxed text-[#536183]">
        回答した裁判 {total}件のうち、各論点を選んだ割合
      </figcaption>
      <ul className="mt-4 space-y-3">
        {rows.map(({ id, label, count }) => (
          <PlotRow key={id} label={label} count={count} total={total} />
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="mt-1 grid sm:grid-cols-[10rem_minmax(0,1fr)_3.5rem] sm:gap-x-4"
      >
        <div className="relative mx-2 h-4 font-mono text-[11px] text-[#536183] sm:col-start-2">
          {[0, 50, 100].map((mark) => (
            <span key={mark} className="absolute -translate-x-1/2" style={{ left: `${mark}%` }}>
              {mark}%
            </span>
          ))}
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-[#536183]">
        複数の資料で同じ裁判に回答した場合、裁判ごとに選んだ論点をまとめています。
      </p>
    </figure>
  );
}

function PlotRow({ label, count, total }: { label: string; count: number; total: number }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 text-sm sm:grid-cols-[10rem_minmax(0,1fr)_3.5rem]">
      <span className="text-[#24364e]">{label}</span>
      <span className="justify-self-end text-xs text-[#536183] tabular-nums sm:col-start-3">
        {count}件
      </span>
      <div
        aria-hidden="true"
        className="relative col-span-2 mx-2 h-5 sm:col-span-1 sm:col-start-2 sm:row-start-1"
      >
        <div className="absolute inset-x-0 top-1/2 border-t border-[#aebfcf]" />
        <div className="absolute inset-y-1 inset-x-0 border-x border-[#aebfcf]" />
        <div className="absolute inset-y-1 left-1/2 border-l border-[#aebfcf]" />
        <div
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#24647b] ring-2 ring-white"
          style={{ left: `${(count / total) * 100}%` }}
        />
      </div>
    </li>
  );
}
