import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AiNotConfiguredError, activeProvider } from "./provider";

/** One narrow job: given an image and a schema, return JSON matching it.
 *  Neither implementation knows anything about tasks or scheduling. */
export interface VisionRequest<T extends z.ZodType> {
  base64: string;
  mediaType: string;
  system: string;
  prompt: string;
  schema: T;
}

export async function readImageAsJson<T extends z.ZodType>(
  req: VisionRequest<T>,
): Promise<z.infer<T>> {
  const provider = activeProvider();
  if (!provider) throw new AiNotConfiguredError();

  const raw =
    provider.name === "gemini"
      ? await viaGemini(req, provider.model)
      : await viaClaude(req, provider.model);

  // The provider promised us this shape; verify rather than trust it.
  const checked = req.schema.safeParse(raw);
  if (!checked.success) {
    throw new Error("The model returned something that did not match the expected shape.");
  }
  return checked.data;
}

/* --------------------------------------------------------------- Gemini --- */

async function viaGemini<T extends z.ZodType>(
  req: VisionRequest<T>,
  model: string,
): Promise<unknown> {
  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const interaction = await client.interactions.create({
    model,
    system_instruction: req.system,
    input: [
      { type: "image", data: req.base64, mime_type: req.mediaType },
      { type: "text", text: req.prompt },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: z.toJSONSchema(req.schema) as Record<string, unknown>,
    },
  });

  const text = interaction.output_text;
  if (!text) throw new Error("The model returned an empty response.");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("The model returned text that was not valid JSON.");
  }
}

/* --------------------------------------------------------------- Claude --- */

async function viaClaude<T extends z.ZodType>(
  req: VisionRequest<T>,
  model: string,
): Promise<unknown> {
  const client = new Anthropic();

  const response = await client.messages.parse({
    model,
    max_tokens: 8000,
    system: req.system,
    thinking: { type: "adaptive" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: req.mediaType as "image/png" | "image/jpeg" | "image/webp" | "image/gif",
              data: req.base64,
            },
          },
          { type: "text", text: req.prompt },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(req.schema) },
  });

  if (!response.parsed_output) {
    throw new Error("The model did not return a readable result.");
  }
  return response.parsed_output;
}
