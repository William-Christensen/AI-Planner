import Anthropic from "@anthropic-ai/sdk";

/** Every AI feature is optional. Nothing in the product may assume a key exists,
 *  and no feature may invent a result when one does not. */
export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let cached: Anthropic | null = null;

export function getClient(): Anthropic {
  if (!isAiConfigured()) {
    throw new AiNotConfiguredError();
  }
  cached ??= new Anthropic();
  return cached;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set");
    this.name = "AiNotConfiguredError";
  }
}

export const MODEL = "claude-opus-5";
