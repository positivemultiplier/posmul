import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACCESS_GATE_COOKIE_NAME,
  deriveAccessGateToken,
  getConfiguredAccessCodes,
  matchConfiguredAccessCode,
} from "@/lib/access-gate";

const GatePayloadSchema = z.object({
  code: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const configuredCodes = getConfiguredAccessCodes();
  if (configuredCodes.length === 0) {
    return NextResponse.json({ ok: true, gateDisabled: true });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "잘못된 요청 형식입니다." }, { status: 400 });
  }

  const parsed = GatePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "입장 코드를 입력해 주세요." }, { status: 400 });
  }

  const matchedCode = matchConfiguredAccessCode(parsed.data.code);
  if (!matchedCode) {
    return NextResponse.json({ ok: false, error: "입장 코드가 일치하지 않습니다." }, { status: 401 });
  }

  const token = await deriveAccessGateToken(matchedCode);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_GATE_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ACCESS_GATE_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
