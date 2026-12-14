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
