import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Send } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { runApi } from "@/client/lib/api-client";
import { getActiveSourceTag, trackOpinionSectionView } from "@/client/lib/metrics";
import {
  type CreateOpinionPayload,
  type OpinionPoint,
  REASON_OPTIONS,
  type ReasonId,
} from "@/shared/domain/opinion";

export default function OpinionForm({
  caseId,
  judgeId,
  edition,
  onSubmitted,
}: {
  readonly caseId: string;
  readonly judgeId?: string | undefined;
  readonly edition: string;
  readonly onSubmitted: (point: OpinionPoint) => void;
}) {
  const [selectedReasons, setSelectedReasons] = useState<Array<ReasonId>>([]);
  const [memo, setMemo] = useState("");
  const [pendingPayload, setPendingPayload] = useState<CreateOpinionPayload | null>(null);
  const [status, setStatus] = useState<"idle" | "submitting" | "sent" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const busyRef = useRef(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          trackOpinionSectionView(caseId, edition, judgeId);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [caseId, edition, judgeId]);

  const toggleReason = (id: ReasonId) => {
    setSelectedReasons((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busyRef.current || selectedReasons.length === 0) return;

    const payload: CreateOpinionPayload = pendingPayload ?? {
      requestId: crypto.randomUUID(),
      caseId,
      judgeId: judgeId ?? null,
      edition,
      reasons: selectedReasons,
      memo: memo.trim().length > 0 ? memo.trim() : null,
      sourceTag: getActiveSourceTag(),
    };

    busyRef.current = true;
    setPendingPayload(payload);
    setStatus("submitting");
    setErrorMessage("");

    try {
      const response = await runApi((client) => client.opinions.submit({ payload }));
      setStatus("sent");
      setPendingPayload(null);
      onSubmitted(response.point);
      await queryClient.invalidateQueries({ queryKey: ["opinions", "plot", caseId] });
    } catch (cause) {
      setStatus("error");
      setErrorMessage(
        cause instanceof Error
          ? cause.message
          : "送信できませんでした。同じ内容でもう一度お試しください。",
      );
    } finally {
      busyRef.current = false;
    }
  };

  const resetForAnother = () => {
    setSelectedReasons([]);
    setMemo("");
    setPendingPayload(null);
    setStatus("idle");
    setErrorMessage("");
  };

  return (
    <section
      ref={sectionRef}
      id="step-gather"
      aria-labelledby="opinion-form-heading"
      className="rounded-2xl border border-[#dce4f2] bg-white p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-[#eef2ff] px-2 py-0.5 text-xs font-bold text-recourt-brandblue">
          STEP 02
        </span>
        <h2 id="opinion-form-heading" className="text-lg font-bold text-[#18233d]">
          意見を募る — 重視した論点と視点を匿名で共有
        </h2>
      </div>
      <p className="mt-2 text-xs leading-[1.8] text-[#5c6a88]">
        読んだ資料をもとに、あなたが重視した論点（最大3つ）と任意の視点メモを匿名で投稿できます。
        裁判官の賛否や評価点ではなく、意見の広がりとして次のプロットに配置されます。
      </p>

      {status === "sent" ? (
        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-start gap-2.5 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <div>
              <p>匿名で意見を共有し、STEP 03 の意見プロットへ反映しました。</p>
              <p className="mt-1 text-xs font-normal text-emerald-800">
                下のプロット上で自分の位置や他の読者の視点・論点分布を確認できます。
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetForAnother}
            className="mt-3 text-xs font-semibold text-emerald-800 underline underline-offset-2"
          >
            別の視点も追加する
          </button>
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} className="mt-5 space-y-5">
          <fieldset disabled={status === "submitting"}>
            <legend className="text-xs font-semibold text-[#24345c]">
              重視した論点を選ぶ（1〜3つ必須 · 現在 {selectedReasons.length}/3）
            </legend>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {REASON_OPTIONS.map((option) => {
                const checked = selectedReasons.includes(option.id);
                const disabled = !checked && selectedReasons.length >= 3;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer flex-col rounded-xl border p-3 ${
                      checked
                        ? "border-recourt-brandblue bg-[#f2f5ff]"
                        : disabled
                          ? "cursor-not-allowed border-[#e9edf5] bg-[#fafbfe] opacity-55"
                          : "border-[#dce4f2] bg-white hover:border-[#9eb1e3]"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-[#18233d]">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggleReason(option.id)}
                        className="h-4 w-4 accent-recourt-brandblue"
                      />
                      {option.label}
                    </span>
                    <span className="mt-1 pl-6 text-[11px] leading-relaxed text-[#5c6a88]">
                      {option.description}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="opinion-memo" className="text-xs font-semibold text-[#24345c]">
                自分の視点・理由メモ（任意 · 匿名でプロット上に公開されます）
              </label>
              <span className="text-[11px] text-[#6b7896]">{memo.length}/200文字</span>
            </div>
            <textarea
              id="opinion-memo"
              rows={3}
              maxLength={200}
              disabled={status === "submitting"}
              value={memo}
              onChange={(event) => setMemo(event.target.value)}
              placeholder="例：多数意見の『国会で議論すべき』という理由と、反対意見の『今すぐ権利を救済すべき』という立場の違いが気になった。"
              className="mt-2 w-full rounded-xl border border-[#cfd9f0] bg-white p-3 text-xs leading-relaxed text-[#18233d] outline-none placeholder:text-[#8895b3] focus:border-recourt-brandblue focus:ring-2 focus:ring-[#dce5ff]"
            />
          </div>

          {status === "error" && errorMessage ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-[#6b7896]">ログイン不要・IPアドレスは保存されません。</p>
            <button
              type="submit"
              disabled={status === "submitting" || selectedReasons.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-recourt-brandblue px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#16249a] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {status === "submitting"
                ? "プロットへ配置しています…"
                : status === "error"
                  ? "同じ内容で再送信する"
                  : "匿名で送信してプロットする"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
