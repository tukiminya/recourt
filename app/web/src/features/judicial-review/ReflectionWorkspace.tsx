import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  reviewReasons,
  type ReviewCase,
  type ReviewJudge,
  type ReviewReflection,
  type ReviewCatalog,
  type ReviewReasonSummary,
} from "@recourt/types";
import { fetchReviewReasons, shareReviewReasons } from "./api-client";

type ReadingContext = { catalog: ReviewCatalog; judge: ReviewJudge; courtCase: ReviewCase };

export default function ReflectionWorkspace({
  catalog,
  judge,
  courtCase,
}: {
  catalog: ReviewCatalog;
  judge: ReviewJudge;
  courtCase: ReviewCase;
}) {
  return (
    <section
      className="rounded-xl border border-[#dce4ee] bg-white px-5 py-7 sm:px-8"
      aria-labelledby="reflection-heading"
    >
      <h2 id="reflection-heading" className="text-xl font-semibold text-[#24364e]">
        重視した論点を共有する
      </h2>
      <ReflectionForm catalog={catalog} judge={judge} courtCase={courtCase} />
      <SharedReasons catalog={catalog} judge={judge} courtCase={courtCase} />
    </section>
  );
}

type Submission =
  | { input: ReviewReflection; status: "pending" | "sent" }
  | { input: ReviewReflection; status: "failed"; error: string };

function ReflectionForm({ catalog, judge, courtCase }: ReadingContext) {
  const [reasons, setReasons] = useState<ReviewReflection["reasons"]>([]);
  const [submission, setSubmission] = useState<Submission | null>(null);
  const busy = useRef(false);
  const queryClient = useQueryClient();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || submission?.status === "sent" || reasons.length === 0) return;

    const input = submission?.input ?? {
      requestId: crypto.randomUUID(),
      reasons,
      caseId: courtCase.id,
      catalogVersion: catalog.version,
    };
    busy.current = true;
    setSubmission({ input, status: "pending" });
    try {
      await shareReviewReasons(judge.id, input);
      setSubmission({ input, status: "sent" });
      void queryClient.invalidateQueries({
        queryKey: ["review-reasons", catalog.version, judge.id, courtCase.id],
      });
    } catch (cause) {
      setSubmission({
        input,
        status: "failed",
        error:
          cause instanceof Error
            ? cause.message
            : "送信できませんでした。同じ内容でもう一度お試しください。",
      });
    } finally {
      busy.current = false;
    }
  }

  const sending = submission?.status === "pending";
  return (
    <form onSubmit={(event) => void submit(event)} className="mt-5">
      <ReasonPicker
        reasons={submission?.input.reasons ?? reasons}
        setReasons={setReasons}
        disabled={submission !== null}
      />
      {submission?.status === "sent" ? (
        <p role="status" className="mt-4 rounded-lg bg-[#edf5f7] p-4 text-sm text-[#24647b]">
          回答を送信しました。
        </p>
      ) : (
        <button
          type="submit"
          disabled={sending || reasons.length === 0}
          className="mt-5 rounded-lg bg-recourt-brandblue px-5 py-3 text-xs font-medium text-white disabled:opacity-40"
        >
          {sending
            ? "送信しています…"
            : submission?.status === "failed"
              ? "同じ論点をもう一度送信"
              : "回答を匿名で送信"}
        </button>
      )}
      {submission?.status === "failed" && (
        <p role="alert" className="mt-3 text-sm leading-[1.8] text-[#a13c34]">
          {submission.error}
        </p>
      )}
    </form>
  );
}

function ReasonPicker({
  reasons,
  setReasons,
  disabled,
}: {
  reasons: ReviewReflection["reasons"];
  setReasons: Dispatch<SetStateAction<ReviewReflection["reasons"]>>;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-semibold text-[#24364e]">重視した論点を選ぶ</legend>
      <p className="mt-2 text-xs leading-[1.9] text-[#657391]">
        この裁判で重視した点を3つまで選べます。送信すると、選んだ論点が匿名で読者の集計に加わります。
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {reviewReasons.map((reason) => (
          <label
            key={reason.id}
            className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${reasons.includes(reason.id) ? "border-[#7a9eb2] bg-[#edf5f7] text-[#234e62]" : "border-[#dce4ee] text-[#536183]"}`}
          >
            <input
              type="checkbox"
              checked={reasons.includes(reason.id)}
              disabled={!reasons.includes(reason.id) && reasons.length >= 3}
              onChange={(event) =>
                setReasons((current) =>
                  event.target.checked
                    ? [...current, reason.id]
                    : current.filter((id) => id !== reason.id),
                )
              }
              className="accent-[#24647b]"
            />
            {reason.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SharedReasons({
  catalog,
  judge,
  courtCase,
}: {
  catalog: ReviewCatalog;
  judge: ReviewJudge;
  courtCase: ReviewCase;
}) {
  const query = useQuery({
    queryKey: ["review-reasons", catalog.version, judge.id, courtCase.id],
    queryFn: ({ signal }) => fetchReviewReasons(judge.id, courtCase.id, catalog.version, signal),
    retry: false,
  });
  return (
    <section
      className="mt-8 border-t border-[#e4eaf1] pt-7"
      aria-labelledby="shared-reasons-heading"
    >
      <h3 id="shared-reasons-heading" className="text-sm font-semibold text-[#24364e]">
        この資料を読んだ人が、重視した論点
      </h3>
      <p className="mt-2 text-xs leading-[1.9] text-[#657391]">
        この裁判官・裁判・資料の版ごとの投稿を集計しています。複数選択を含む投稿件数で、人数や世論を示す調査ではありません。
      </p>
      {query.isPending && (
        <p role="status" className="mt-4 text-xs text-[#657391]">
          共有された論点を読み込んでいます…
        </p>
      )}
      {query.error && (
        <div role="alert" className="mt-4 text-xs leading-[1.9] text-[#657391]">
          <p>{query.error.message}</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-2 text-[#24647b] underline"
          >
            集計をもう一度読み込む
          </button>
        </div>
      )}
      {query.data && <ReasonDistribution summary={query.data} />}
    </section>
  );
}

function ReasonDistribution({ summary }: { summary: ReviewReasonSummary }) {
  return (
    <>
      <p className="mt-5 text-xs text-[#536183]">
        {summary.total}件の投稿
        {summary.total === 0 ? " · まだ共有された論点はありません。" : " · 複数選択あり"}
      </p>
      <ul className="mt-4 space-y-4">
        {reviewReasons.map((reason) => {
          const count = summary.reasons.find((item) => item.id === reason.id)?.count ?? 0;
          return (
            <li key={reason.id}>
              <div className="flex items-center justify-between gap-4 text-xs text-[#536183]">
                <span>{reason.label}</span>
                <span>{count}件</span>
              </div>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#edf1f5]"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-[#4f8ba4]"
                  style={{
                    width: `${summary.total ? Math.min(100, (count / summary.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
