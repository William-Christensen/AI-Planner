import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { activeProvider, isAiConfigured } from "./provider";

const KEYS = ["GEMINI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_MODEL", "ANTHROPIC_MODEL"] as const;

describe("provider selection", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    for (const k of KEYS) delete process.env[k];
  });

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("reports nothing configured when no key is present", () => {
    expect(activeProvider()).toBeNull();
    expect(isAiConfigured()).toBe(false);
  });

  it("uses Gemini when only a Gemini key is set", () => {
    process.env.GEMINI_API_KEY = "test";
    expect(activeProvider()).toMatchObject({ name: "gemini", label: "Google Gemini" });
  });

  it("uses Claude when only an Anthropic key is set", () => {
    process.env.ANTHROPIC_API_KEY = "test";
    expect(activeProvider()).toMatchObject({ name: "anthropic", label: "Claude" });
  });

  it("prefers Gemini when both are set, because it is the free one", () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.ANTHROPIC_API_KEY = "test";
    expect(activeProvider()?.name).toBe("gemini");
  });

  it("lets the model be overridden without touching code", () => {
    process.env.GEMINI_API_KEY = "test";
    process.env.GEMINI_MODEL = "gemini-experimental";
    expect(activeProvider()?.model).toBe("gemini-experimental");
  });

  it("falls back to a default model when none is named", () => {
    process.env.GEMINI_API_KEY = "test";
    expect(activeProvider()?.model).toBeTruthy();
  });
});
