/** Turning a provider error into something a student can act on.
 *
 * Neither SDK puts the useful part in `error.message` — Gemini's reads
 * `400 API error occurred: {"httpMeta":{...}}`. The actionable detail is in the
 * status code and the raw JSON body, so classify on those.
 */

export type AiFailure =
  | "bad_key"
  | "rate_limited"
  | "bad_model"
  | "too_large"
  | "safety"
  | "unreadable"
  | "unknown";

export interface AiErrorInfo {
  failure: AiFailure;
  message: string;
}

function statusOf(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const e = err as Record<string, unknown>;
  for (const key of ["statusCode", "status"]) {
    const v = e[key];
    if (typeof v === "number") return v;
  }
  return null;
}

function textOf(err: unknown): string {
  if (typeof err !== "object" || err === null) return String(err ?? "");
  const e = err as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof e.body === "string") parts.push(e.body);
  if (typeof e.message === "string") parts.push(e.message);
  const cause = e.cause as Record<string, unknown> | undefined;
  if (cause && typeof cause.body === "string") parts.push(cause.body);
  return parts.join(" ");
}

export function describeAiError(err: unknown): AiErrorInfo {
  const status = statusOf(err);
  const text = textOf(err);

  if (/API_KEY_INVALID|API key not valid|invalid[_ ]api[_ ]key|authentication_error|unauthenticated/i.test(text)
      || status === 401 || status === 403) {
    return {
      failure: "bad_key",
      message:
        "That API key was rejected. Check GEMINI_API_KEY in .env.local — copy it again from " +
        "aistudio.google.com, and restart the dev server after editing the file.",
    };
  }

  if (/RESOURCE_EXHAUSTED|rate.?limit|quota|too many requests/i.test(text) || status === 429) {
    return {
      failure: "rate_limited",
      message: "The free tier's limit was reached. Wait a minute and try again.",
    };
  }

  if (/NOT_FOUND|is not found|not supported for|unknown model|does not exist/i.test(text)
      || status === 404) {
    return {
      failure: "bad_model",
      message:
        "That model name was not recognised. Set GEMINI_MODEL in .env.local to a model your " +
        "key can use, then restart the dev server.",
    };
  }

  if (/too large|payload size|request entity/i.test(text) || status === 413) {
    return {
      failure: "too_large",
      message: "That image is too big. Retake it at a lower resolution.",
    };
  }

  if (/SAFETY|blocked|content policy|prohibited/i.test(text)) {
    return {
      failure: "safety",
      message: "The service declined to process that image. Try a different photo.",
    };
  }

  if (/did not return|not valid JSON|did not match|empty response/i.test(text)) {
    return {
      failure: "unreadable",
      message: "The image could not be read clearly. Try a sharper, better-lit photo.",
    };
  }

  return {
    failure: "unknown",
    message: "Could not read that image. Try a clearer, better-lit photo.",
  };
}
