import { Cause, Effect, Exit, Option, Schema } from "effect";
import { CaseRepository } from "@/server/repositories/case-repo";
import { AiService } from "@/server/services/ai";
import { ChatRequest, ExplainRequest, type ReadingStreamEvent } from "@/shared/domain/reading";
import { NotFoundError } from "@/shared/errors";

const EXPLAIN_ROUTE = /^\/api\/cases\/([^/]+)\/explain$/;
const CHAT_ROUTE = /^\/api\/cases\/([^/]+)\/chat$/;

const encodeSseEvent = (event: ReadingStreamEvent): Uint8Array =>
  new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);

const jsonError = (status: number, message: string): Response =>
  new Response(JSON.stringify({ message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

export const matchReadingSseRoute = (
  request: Request,
): { readonly kind: "explain" | "chat"; readonly caseId: string } | null => {
  if (request.method !== "POST") return null;
  const pathname = new URL(request.url).pathname;

  const explainMatch = pathname.match(EXPLAIN_ROUTE);
  if (explainMatch?.[1]) {
    return { kind: "explain", caseId: decodeURIComponent(explainMatch[1]) };
  }

  const chatMatch = pathname.match(CHAT_ROUTE);
  if (chatMatch?.[1]) {
    return { kind: "chat", caseId: decodeURIComponent(chatMatch[1]) };
  }

  return null;
};

export const handleReadingSse = (
  request: Request,
  route: { readonly kind: "explain" | "chat"; readonly caseId: string },
): Effect.Effect<Response, never, CaseRepository | AiService> =>
  Effect.gen(function* () {
    const caseRepo = yield* CaseRepository;
    const aiService = yield* AiService;

    const rawBodyExit = yield* Effect.exit(
      Effect.tryPromise({
        try: () => request.json(),
        catch: () => "invalid_json" as const,
      }),
    );

    if (Exit.isFailure(rawBodyExit)) {
      return jsonError(400, "リクエスト本文の JSON を読み取れませんでした。");
    }

    const courtCaseExit = yield* Effect.exit(caseRepo.getById(route.caseId));
    if (Exit.isFailure(courtCaseExit)) {
      const failure = Cause.findErrorOption(courtCaseExit.cause);
      if (Option.isSome(failure)) {
        return jsonError(failure.value instanceof NotFoundError ? 404 : 500, failure.value.message);
      }
      return jsonError(500, "判例データの取得に失敗しました。");
    }
    const courtCase = courtCaseExit.value;

    let generationInput: Parameters<typeof aiService.streamReading>[0];

    if (route.kind === "explain") {
      const parsed = Schema.decodeUnknownExit(ExplainRequest)(rawBodyExit.value);
      if (Exit.isFailure(parsed)) {
        return jsonError(400, "解説リクエストのパラメータを確認してください。");
      }
      generationInput = {
        courtCase,
        section: parsed.value.section,
        depth: parsed.value.depth,
        ...(parsed.value.judgeId ? { judgeId: parsed.value.judgeId } : {}),
        signal: request.signal,
      };
    } else {
      const parsed = Schema.decodeUnknownExit(ChatRequest)(rawBodyExit.value);
      if (Exit.isFailure(parsed)) {
        return jsonError(400, "対話リクエストのパラメータを確認してください。");
      }
      if (parsed.value.messages.length === 0 || parsed.value.messages.length > 20) {
        return jsonError(400, "会話履歴は1〜20件の範囲で送信してください。");
      }
      const lastMessage = parsed.value.messages.at(-1);
      if (!lastMessage || lastMessage.role !== "user" || lastMessage.content.trim().length === 0) {
        return jsonError(400, "質問を入力してください。");
      }
      generationInput = {
        courtCase,
        section: parsed.value.section,
        depth: parsed.value.depth,
        ...(parsed.value.judgeId ? { judgeId: parsed.value.judgeId } : {}),
        messages: parsed.value.messages,
        ...(parsed.value.reDiscussion ? { reDiscussion: parsed.value.reDiscussion } : {}),
        signal: request.signal,
      };
    }

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const emit = (event: ReadingStreamEvent) => {
          try {
            controller.enqueue(encodeSseEvent(event));
          } catch {
            // Client already closed the stream.
          }
        };

        void Effect.runPromise(
          aiService.streamReading(generationInput, emit).pipe(
            Effect.catch((error) =>
              Effect.sync(() => {
                emit({
                  type: "error",
                  message: error.message || "AI 読解の生成に失敗しました。",
                });
              }),
            ),
          ),
        ).finally(() => {
          try {
            controller.close();
          } catch {
            // Stream already closed.
          }
        });
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store",
        Connection: "keep-alive",
      },
    });
  });
