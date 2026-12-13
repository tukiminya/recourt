import { MessageCircle, RotateCcw, Send, Wrench, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import LawAwareText from "@/client/components/LawAwareText";
import { streamChatCase } from "@/client/lib/api-client";
import type { CaseDetail } from "@/shared/domain/case";
import type { LawMention } from "@/shared/domain/law";
import { REASON_LABEL_MAP, type ReasonId } from "@/shared/domain/opinion";
import type {
  ChatMessage,
  ReadingDepth,
  ReadingParagraph,
  ReadingSection,
  ReDiscussionContext,
} from "@/shared/domain/reading";

type UiMessage =
  | { readonly id: string; readonly role: "user"; readonly content: string }
  | {
      readonly id: string;
      readonly role: "assistant";
      readonly content: string;
      readonly paragraphs: ReadonlyArray<ReadingParagraph>;
      readonly toolLogs: ReadonlyArray<string>;
    };

export default function CaseChatPanel({
  courtCase,
  judgeId,
  section,
  depth,
  reDiscussion,
  draftQuestion,
  onClearReDiscussion,
  onAskAboutLaw,
}: {
  readonly courtCase: CaseDetail;
  readonly judgeId?: string | undefined;
  readonly section: ReadingSection;
  readonly depth: ReadingDepth;
  readonly reDiscussion: ReDiscussionContext | null;
  readonly draftQuestion: { readonly id: number; readonly text: string } | null;
  readonly onClearReDiscussion: () => void;
  readonly onAskAboutLaw: (mention: LawMention) => void;
}) {
  const [messages, setMessages] = useState<Array<UiMessage>>([]);
  const [input, setInput] = useState("");
  const [appliedDraftId, setAppliedDraftId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  if (draftQuestion && draftQuestion.id !== appliedDraftId) {
    setAppliedDraftId(draftQuestion.id);
    setInput(draftQuestion.text);
  }

  useEffect(() => {
    if (draftQuestion) {
      inputRef.current?.focus();
    }
  }, [draftQuestion]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: UiMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };
    const assistantId = crypto.randomUUID();
    const historyPayload: Array<ChatMessage> = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: trimmed },
    ];

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: "assistant", content: "", paragraphs: [], toolLogs: [] },
    ]);
    setInput("");
    setError("");
    setSending(true);

    const collectedParagraphs: Array<ReadingParagraph> = [];
    const collectedTools: Array<string> = [];

    try {
      await streamChatCase(
        courtCase.id,
        {
          section,
          depth,
          ...(judgeId ? { judgeId } : {}),
          messages: historyPayload,
          ...(reDiscussion ? { reDiscussion } : {}),
        },
        (streamEvent) => {
          if (controller.signal.aborted) return;
          if (streamEvent.type === "tool") {
            collectedTools.push(streamEvent.label);
          } else if (streamEvent.type === "paragraph") {
            collectedParagraphs.push(streamEvent.paragraph);
          }
          setMessages((prev) =>
            prev.map((item) =>
              item.id === assistantId && item.role === "assistant"
                ? {
                    ...item,
                    content: collectedParagraphs.map((p) => p.text).join("\n"),
                    paragraphs: [...collectedParagraphs],
                    toolLogs: [...collectedTools],
                  }
                : item,
            ),
          );
        },
        controller.signal,
      );
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "対話の送信に失敗しました。");
        setMessages((prev) => prev.filter((item) => item.id !== assistantId));
      }
    } finally {
      if (!controller.signal.aborted) {
        setSending(false);
      }
    }
  };

  return (
    <div
      id="case-chat-panel"
      className="flex flex-col rounded-2xl border border-[#dce4f2] bg-white p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-recourt-brandblue" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#18233d]">AI と対話・再議論する</h3>
        </div>
        <span className="text-[11px] text-[#6b7896]">履歴は画面内のみ保持</span>
      </div>

      {/* Step 04 からの循環コンテキストバナー */}
      {reDiscussion ? (
        <div className="mt-3 rounded-xl border border-recourt-brandblue/30 bg-[#eef2ff] p-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-recourt-brandblue">
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>STEP 04 再議論コンテキスト: {reDiscussion.clusterLabel}</span>
            </div>
            <button
              type="button"
              onClick={onClearReDiscussion}
              aria-label="再議論コンテキストを解除"
              className="rounded p-0.5 text-[#4a597a] hover:bg-white/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 text-[11px] text-[#384870]">
            論点:{" "}
            {reDiscussion.reasonIds.map((id) => REASON_LABEL_MAP[id as ReasonId] ?? id).join("・")}
            {reDiscussion.memo ? ` ／ 「${reDiscussion.memo}」` : ""}
          </p>
        </div>
      ) : null}

      {/* 会話ログ */}
      <div className="mt-4 max-h-[420px] min-h-[180px] flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d6e0f2] bg-[#fafcff] p-4 text-xs leading-relaxed text-[#5c6a88]">
            <p className="font-medium text-[#24345c]">気になる論点や個別意見の違いを質問できます</p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[
                "多数意見と反対意見はどこが一番違いますか？",
                "この裁判で中心になった条文の意味を教えてください",
                "もっと簡単に3行くらいで整理してください",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => setInput(suggestion)}
                  className="rounded-full border border-[#d6e0f2] bg-white px-2.5 py-1 text-[11px] text-[#2c3d66] hover:border-recourt-brandblue hover:text-recourt-brandblue"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-recourt-brandblue px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-white">
                  {message.content}
                </div>
              </div>
            ) : (
              <div
                key={message.id}
                className="space-y-2 rounded-2xl rounded-bl-sm border border-[#e4eaf4] bg-[#f8faff] p-3.5 text-xs leading-[1.8] text-[#18233d]"
              >
                {message.toolLogs.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {message.toolLogs.map((label, idx) => (
                      <span
                        key={`${label}-${idx}`}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-recourt-brandblue"
                      >
                        <Wrench className="h-2.5 w-2.5" aria-hidden="true" />
                        {label}
                      </span>
                    ))}
                  </div>
                ) : null}

                {message.paragraphs.length === 0 ? (
                  <p className="text-[#637194]">資料と法令を確かめています…</p>
                ) : (
                  message.paragraphs.map((paragraph, idx) => (
                    <p key={idx}>
                      <LawAwareText
                        text={paragraph.text}
                        lawMentions={paragraph.lawMentions}
                        onAskAboutLaw={onAskAboutLaw}
                      />
                    </p>
                  ))
                )}
              </div>
            ),
          )
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
          {error}
        </p>
      ) : null}

      <form onSubmit={(event) => void sendMessage(event)} className="mt-4 flex flex-col gap-2">
        <textarea
          ref={inputRef}
          rows={2}
          maxLength={2000}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={
            reDiscussion
              ? `「${reDiscussion.clusterLabel}」の視点について AI と議論する…`
              : "判決の理由や個別意見、関連する条文について質問する…"
          }
          className="w-full rounded-xl border border-[#cfd9f0] bg-white p-2.5 text-xs leading-relaxed text-[#18233d] outline-none placeholder:text-[#8895b3] focus:border-recourt-brandblue focus:ring-2 focus:ring-[#dce5ff]"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || input.trim().length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-recourt-brandblue px-4 py-2 text-xs font-semibold text-white hover:bg-[#16249a] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {sending ? "回答を生成中…" : "送信"}
          </button>
        </div>
      </form>
    </div>
  );
}
