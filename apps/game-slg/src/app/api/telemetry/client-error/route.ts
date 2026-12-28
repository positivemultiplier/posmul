import { NextResponse } from "next/server";

interface ClientTelemetryPayload {
  readonly kind?: string;
  readonly message?: string;
  readonly stack?: string;
  readonly frameMs?: number;
  readonly zoom?: number;
  readonly tier?: string;
  readonly visibleTiles?: number;
  readonly url?: string;
}

const ALLOWED_KINDS = new Set([
  "JS_ERROR",
  "PROMISE_REJECTION",
  "CANVAS_RENDER_ERROR",
  "FRAME_FREEZE",
]);

function trimText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : undefined;
}

export async function POST(request: Request) {
  try {
    const raw = (await request.json()) as ClientTelemetryPayload;
    const kind =
      typeof raw.kind === "string" && ALLOWED_KINDS.has(raw.kind)
        ? raw.kind
        : "JS_ERROR";
    const message = trimText(raw.message, 300) ?? "Unknown client telemetry event";
    const record = {
      tag: "SLG_CLIENT_TELEMETRY",
      kind,
      message,
      stack: trimText(raw.stack, 800),
      frameMs: typeof raw.frameMs === "number" ? Math.round(raw.frameMs) : undefined,
      zoom: typeof raw.zoom === "number" ? Number(raw.zoom.toFixed(3)) : undefined,
      tier: trimText(raw.tier, 32),
      visibleTiles:
        typeof raw.visibleTiles === "number" ? Math.round(raw.visibleTiles) : undefined,
      url: trimText(raw.url, 200),
      userAgent: trimText(request.headers.get("user-agent"), 160),
      receivedAt: new Date().toISOString(),
    };

    if (kind === "FRAME_FREEZE") {
      console.warn(JSON.stringify(record));
    } else {
      console.error(JSON.stringify(record));
    }

    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
