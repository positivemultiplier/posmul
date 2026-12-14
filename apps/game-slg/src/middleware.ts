import { NextResponse, type NextRequest } from "next/server";
import {
  ACCESS_GATE_COOKIE_NAME,
  constantTimeEqual,
  deriveAccessGateToken,
  getConfiguredAccessCode,
} from "@/lib/access-gate";

const PUBLIC_PREFIXES = ["/_next", "/assets", "/gate", "/api/gate", "/api/cron"];
const PUBLIC_EXACT = new Set(["/favicon.ico", "/icon.svg", "/robots.txt"]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function middleware(request: NextRequest) {
  const configuredCode = getConfiguredAccessCode();
  // 환경변수가 미설정된 로컬 개발 환경에서는 게이트 비활성
  if (!configuredCode) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const cookieToken = request.cookies.get(ACCESS_GATE_COOKIE_NAME)?.value ?? "";
  const expectedToken = await deriveAccessGateToken(configuredCode);
  if (cookieToken && constantTimeEqual(cookieToken, expectedToken)) {
    return NextResponse.next();
  }

  // 비인증 API 호출 또는 Next.js Server Action(Next-Action 헤더)은 리다이렉트 대신 401 JSON으로 즉시 차단
  const isApiOrServerAction =
    pathname.startsWith("/api/") ||
    request.headers.has("next-action") ||
    (request.method !== "GET" && request.method !== "HEAD");
  if (isApiOrServerAction) {
    return NextResponse.json(
      { ok: false, error: "비공개 프리뷰 입장 코드 인증이 필요합니다." },
      { status: 401 }
    );
  }

  const gateUrl = request.nextUrl.clone();
  gateUrl.pathname = "/gate";
  gateUrl.search = "";
  const nextTarget = `${pathname}${search}`;
  if (nextTarget && nextTarget !== "/") {
    gateUrl.searchParams.set("next", nextTarget);
  }
  return NextResponse.redirect(gateUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|assets/).*)"],
};
