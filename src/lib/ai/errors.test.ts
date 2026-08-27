import { describe, expect, it } from "vitest";
import { describeAiError } from "./errors";

/* The Gemini fixture below is the real payload observed from the API when a
   bogus key is sent — note that `message` is useless and the detail lives in
   `body`, which is exactly what this classifier exists to handle. */

const geminiBadKey = Object.assign(
  new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
  {
    statusCode: 400,
    body: JSON.stringify([{
      error: {
        code: 400,
        message: "API key not valid. Please pass a valid API key.",
        status: "INVALID_ARGUMENT",
        details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }],
      },
    }]),
  },
);

describe("provider error classification", () => {
  it("recognises a rejected Gemini key from the body, not the message", () => {
    const r = describeAiError(geminiBadKey);
    expect(r.failure).toBe("bad_key");
    expect(r.message).toMatch(/GEMINI_API_KEY/);
    // The old behaviour told the user to retake the photo. It must not do that.
    expect(r.message).not.toMatch(/better-lit/);
  });

  it("recognises a 401 with no useful text", () => {
    expect(describeAiError({ status: 401, message: "Unauthorized" }).failure).toBe("bad_key");
  });

  it("recognises rate limiting by status", () => {
    expect(describeAiError({ statusCode: 429, body: "" }).failure).toBe("rate_limited");
  });

  it("recognises rate limiting by Google's reason string", () => {
    const r = describeAiError({ statusCode: 400, body: '{"error":{"status":"RESOURCE_EXHAUSTED"}}' });
    expect(r.failure).toBe("rate_limited");
  });

  it("recognises an unknown model", () => {
    const r = describeAiError({
      statusCode: 404,
      body: '{"error":{"message":"models/nope is not found","status":"NOT_FOUND"}}',
    });
    expect(r.failure).toBe("bad_model");
    expect(r.message).toMatch(/GEMINI_MODEL/);
  });

  it("recognises an oversized payload", () => {
    expect(describeAiError({ statusCode: 413, body: "request entity too large" }).failure)
      .toBe("too_large");
  });

  it("recognises a safety block", () => {
    expect(describeAiError({ statusCode: 400, body: '{"promptFeedback":{"blockReason":"SAFETY"}}' })
      .failure).toBe("safety");
  });

  it("recognises our own shape-mismatch error", () => {
    const r = describeAiError(new Error("The model returned text that was not valid JSON."));
    expect(r.failure).toBe("unreadable");
  });

  it("falls back to a photo-quality hint only when nothing else matches", () => {
    const r = describeAiError(new Error("socket hang up"));
    expect(r.failure).toBe("unknown");
    expect(r.message).toMatch(/clearer/);
  });

  it("digs into a nested cause", () => {
    const r = describeAiError({
      message: "wrapped",
      cause: { body: '{"error":{"reason":"API_KEY_INVALID"}}' },
    });
    expect(r.failure).toBe("bad_key");
  });

  it("never throws on odd input", () => {
    for (const v of [null, undefined, "", 42, {}, []]) {
      expect(() => describeAiError(v)).not.toThrow();
    }
  });
});
