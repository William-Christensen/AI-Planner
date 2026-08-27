import { NextResponse } from "next/server";
import { AiNotConfiguredError, activeProvider, isAiConfigured } from "@/lib/ai/provider";
import { describeAiError } from "@/lib/ai/errors";
import {
  checkImage, extractTasksFromImage, toDraftTasks,
} from "@/lib/ai/images";
import type { MediaType } from "@/lib/ai/images";

export const runtime = "nodejs";
export const maxDuration = 60;

/** GET tells the client whether the feature is available, so the UI can hide or
 *  explain itself rather than failing at the moment of use. */
export function GET() {
  const p = activeProvider();
  return NextResponse.json({
    configured: p !== null,
    provider: p ? p.label : null,
  });
}

export async function POST(req: Request) {
  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error: "not_configured",
        message:
          "Image reading needs an AI key. Add GEMINI_API_KEY (free at aistudio.google.com) " +
          "to .env.local and restart the server.",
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
    const { failure, message } = describeAiError(err);
    return NextResponse.json({ error: failure, message }, { status: 502 });
  }
}
