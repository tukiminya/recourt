import { Effect, ManagedRuntime } from "effect";
import { FetchHttpClient } from "effect/http";
import { HttpApiClient } from "effect/http-api";
import { AppApi } from "@/shared/api";
import type { ChatRequest, ExplainRequest, ReadingStreamEvent } from "@/shared/domain/reading";

const runtime = ManagedRuntime.make(FetchHttpClient.layer);

export const apiClientEffect = HttpApiClient.make(AppApi, {
  baseUrl: typeof window !== "undefined" ? window.location.origin : "http://localhost",
});

export type AppApiClient = HttpApiClient.ForApi<typeof AppApi>;

export function runApi<A, E>(fn: (client: AppApiClient) => Effect.Effect<A, E>): Promise<A> {
  return runtime.runPromise(Effect.flatMap(apiClientEffect, fn));
}

async function consumeSseResponse(
  response: Response,
  onEvent: (event: ReadingStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!response.ok) {
    let message = `リクエストに失敗しました (${response.status})`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body.message) message = body.message;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  if (!response.body) {
    throw new Error("レスポンスストリームを読み取れませんでした。");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel();
        return;
      }
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() ?? "";

      for (const chunk of chunks) {
        const dataLines = chunk
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim());
        if (dataLines.length === 0) continue;

        const payload = dataLines.join("\n");
        try {
          const event = JSON.parse(payload) as ReadingStreamEvent;
          onEvent(event);
          if (event.type === "error") {
            throw new Error(event.message);
          }
        } catch (err) {
          if (err instanceof Error && err.message !== "Unexpected end of JSON input") {
            throw err;
          }
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function streamExplainCase(
  caseId: string,
  payload: ExplainRequest,
  onEvent: (event: ReadingStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/explain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
  await consumeSseResponse(response, onEvent, signal);
}

export async function streamChatCase(
  caseId: string,
  payload: ChatRequest,
  onEvent: (event: ReadingStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`/api/cases/${encodeURIComponent(caseId)}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    ...(signal ? { signal } : {}),
  });
  await consumeSseResponse(response, onEvent, signal);
}
