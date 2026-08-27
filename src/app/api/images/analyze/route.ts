import { NextResponse } from "next/server";
import { AiNotConfiguredError, isAiConfigured } from "@/lib/ai/client";
import {
  checkImage, extractTasksFromImage, toDraftTasks,
} from "@/lib/ai/images";
import type { MediaType } from "@/lib/ai/images";

export const runtime = "nodejs";
export const maxDuration = 60;

/** GET tells the client whether the feature is available, so the UI can hide or
 *  explain itself rather than failing at the moment of use. */
export function GET() {
  return NextResponse.json({ configured: isAiConfigured() });
}

export async function POST(req: Request) {
  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error: "not_configured",
        message:
          "Image reading needs an Anthropic API key. Add ANTHROPIC_API_KEY to .env.local and restart the server.",
      },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "bad_request", message: "That upload could not be read." },
      { status: 400 },
    );
  }

  const file = form.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "bad_request", message: "No image was attached." },
      { status: 400 },
    );
  }

  const check = checkImage(file.type, file.size);
  if (!check.ok) {
    return NextResponse.json({ error: "bad_image", message: check.error }, { status: 400 });
  }

  const hintRaw = form.get("hint");
  const hint = typeof hintRaw === "string" && hintRaw.trim() ? hintRaw.trim().slice(0, 300) : undefined;

  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const extraction = await extractTasksFromImage({
      base64,
      mediaType: file.type as MediaType,
      hint,
    });

    return NextResponse.json({
      documentKind: extraction.documentKind,
      summary: extraction.summary,
      uncertainties: extraction.uncertainties,
      drafts: toDraftTasks(extraction),
    });
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      return NextResponse.json(
        { error: "not_configured", message: err.message },
        { status: 503 },
      );
    }
    // Never leak provider internals to the browser; log server-side instead.
    console.error("image analysis failed:", err);
    const message =
      err instanceof Error && /rate|429/i.test(err.message)
        ? "The AI service is busy. Try again in a moment."
        : "Could not read that image. Try a clearer, better-lit photo.";
    return NextResponse.json({ error: "analysis_failed", message }, { status: 502 });
  }
}
