/** Which AI backend, if any, this deployment can use.
 *
 * The product must work with none of them configured, so this returns null
 * rather than throwing, and every caller is expected to handle null.
 */
export type ProviderName = "gemini" | "anthropic";

export interface ProviderInfo {
  name: ProviderName;
  label: string;
  model: string;
}

/** Gemini first: it has a free tier, so it is the one most users will have. */
export function activeProvider(): ProviderInfo | null {
  if (process.env.GEMINI_API_KEY) {
    return {
      name: "gemini",
      label: "Google Gemini",
      model: process.env.GEMINI_MODEL || "gemini-3.7-flash",
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      name: "anthropic",
      label: "Claude",
      model: process.env.ANTHROPIC_MODEL || "claude-opus-5",
    };
  }
  return null;
}

export function isAiConfigured(): boolean {
  return activeProvider() !== null;
}

export class AiNotConfiguredError extends Error {
  constructor() {
    super(
      "No AI key is set. Add GEMINI_API_KEY (free tier at aistudio.google.com) " +
        "or ANTHROPIC_API_KEY to .env.local.",
    );
    this.name = "AiNotConfiguredError";
  }
}
