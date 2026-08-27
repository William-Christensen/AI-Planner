import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { MODEL, getClient } from "./client";
import type { Confidence, Task } from "@/lib/core/types";

/* ---------------------------------------------------------------- input --- */

export const ALLOWED_TYPES = [
  "image/png", "image/jpeg", "image/webp", "image/gif",
] as const;

/** Anthropic's per-image ceiling is 5MB of base64, so cap the raw bytes below it. */
export const MAX_BYTES = 3_500_000;

export type MediaType = (typeof ALLOWED_TYPES)[number];

export interface ImageCheck {
  ok: boolean;
  error?: string;
}

export function checkImage(type: string, bytes: number): ImageCheck {
  if (!ALLOWED_TYPES.includes(type as MediaType)) {
    return { ok: false, error: "That file type is not supported. Use PNG, JPEG, WebP, or GIF." };
  }
  if (bytes <= 0) return { ok: false, error: "That file is empty." };
  if (bytes > MAX_BYTES) {
    return {
      ok: false,
      error: `That image is ${(bytes / 1e6).toFixed(1)} MB. The limit is ${(MAX_BYTES / 1e6).toFixed(1)} MB — take the photo again at a lower resolution.`,
    };
  }
  return { ok: true };
}

/* --------------------------------------------------------------- schema --- */

const ExtractedTask = z.object({
  title: z.string().describe("Short imperative task name, e.g. 'Problem set 7, questions 1-20'"),
  detail: z.string().nullable().describe("Extra instructions visible in the image, or null"),
  courseName: z.string().nullable().describe("Course name if it appears in the image, else null"),
  dueDateText: z.string().nullable()
    .describe("The due date EXACTLY as written in the image, e.g. 'Fri 10/14'. Null if none is shown."),
  dueDateIso: z.string().nullable()
    .describe("dueDateText resolved to ISO 8601, ONLY if the image states an unambiguous date. Else null."),
  dueConfidence: z.enum(["verified", "estimated", "unverified"])
    .describe("verified = a date is plainly written; estimated = implied but not explicit; unverified = no date shown"),
  estimatedMinutes: z.number().int().min(5).max(600),
  difficulty: z.number().int().min(1).max(5),
  evidence: z.string()
    .describe("The exact text or region of the image this task came from. Must be something actually visible."),
});

const Extraction = z.object({
  documentKind: z.enum([
    "homework", "worksheet", "notes", "syllabus", "whiteboard", "instructions", "other", "unreadable",
  ]),
  summary: z.string().describe("One sentence on what this image shows"),
  tasks: z.array(ExtractedTask),
  uncertainties: z.array(z.string())
    .describe("Anything you could not read or could not determine. Say so rather than guessing."),
});

export type Extraction = z.infer<typeof Extraction>;
export type ExtractedTask = z.infer<typeof ExtractedTask>;

/* --------------------------------------------------------------- prompt --- */

const SYSTEM = `You read photographs of schoolwork and turn them into tasks.

Rules that matter more than being helpful:

1. Only report what is actually visible. Never infer an assignment that is not shown.
2. Never invent a due date. Put the date exactly as written in dueDateText. Set
   dueDateIso only when the image states an unambiguous date; if the image says
   "Friday" with no other context, dueDateIso is null and dueConfidence is
   "estimated". If no date appears at all, dueDateText is null, dueDateIso is
   null, and dueConfidence is "unverified".
3. Every task must carry evidence: the literal text you read it from. If you
   cannot quote the image for it, do not report it.
4. If the image is blurry, cropped, or unreadable, say so in uncertainties and
   return the tasks you can actually support - possibly none.
5. Split genuinely separate work into separate tasks. Do not split one
   assignment into per-question tasks.
6. estimatedMinutes is how long the work takes a typical student. Base it on the
   visible quantity of work: twenty algebra problems is not the same as three
   essay questions.

Being wrong is worse than being incomplete.`;

function userPrompt(todayIso: string, hint?: string): string {
  return [
    `Today is ${todayIso}. Use it to resolve relative dates only when the image`,
    `makes the year or week unambiguous.`,
    hint ? `\nThe person who uploaded this says: ${hint}` : "",
    `\nRead the image and extract the schoolwork it contains.`,
  ].join(" ");
}

/* ------------------------------------------------------------- the call --- */

export interface ExtractOptions {
  base64: string;
  mediaType: MediaType;
  hint?: string;
  now?: Date;
}

export async function extractTasksFromImage(opts: ExtractOptions): Promise<Extraction> {
  const client = getClient();
  const today = (opts.now ?? new Date()).toISOString().slice(0, 10);

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    thinking: { type: "adaptive" },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: opts.mediaType, data: opts.base64 },
          },
          { type: "text", text: userPrompt(today, opts.hint) },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(Extraction) },
  });

  const parsed = response.parsed_output;
  if (!parsed) {
    throw new Error("The model did not return a readable result. Try a clearer photo.");
  }
  return parsed;
}

/* -------------------------------------------------------------- mapping --- */

/** A date the model claims is real still has to survive being parsed. */
export function resolveDue(
  t: Pick<ExtractedTask, "dueDateIso" | "dueConfidence">,
): { dueAt: string | null; confidence: Confidence } {
  if (!t.dueDateIso) {
    return { dueAt: null, confidence: t.dueConfidence === "verified" ? "unverified" : t.dueConfidence };
  }
  const ts = Date.parse(t.dueDateIso);
  if (Number.isNaN(ts)) return { dueAt: null, confidence: "unverified" };
  return { dueAt: new Date(ts).toISOString(), confidence: t.dueConfidence };
}

export interface DraftTask extends Omit<Task, "id"> {
  evidence: string;
  courseName: string | null;
}

/**
 * Turn a model result into task drafts. Nothing here is saved — the user
 * reviews these first. `source` is "image" and confidence is carried through,
 * so an AI guess can never be displayed as a confirmed fact.
 */
export function toDraftTasks(extraction: Extraction, now = new Date()): DraftTask[] {
  const stamp = now.toISOString();
  return extraction.tasks.map((t) => {
    const { dueAt, confidence } = resolveDue(t);
    return {
      title: t.title.slice(0, 200),
      description: t.detail,
      courseId: null,
      courseName: t.courseName,
      dueAt,
      status: "todo" as const,
      estimatedMinutes: null,
      aiEstimatedMinutes: t.estimatedMinutes,
      actualMinutes: null,
      difficulty: t.difficulty,
      importance: 3,
      userPriority: null,
      blockedByTaskId: null,
      requiresPrep: false,
      isExamPrep: false,
      source: "image" as const,
      sourceRef: null,
      dueConfidence: confidence,
      userEdited: false,
      createdAt: stamp,
      updatedAt: stamp,
      completedAt: null,
      evidence: t.evidence,
    };
  });
}
