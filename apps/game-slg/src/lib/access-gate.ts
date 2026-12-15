export const ACCESS_GATE_COOKIE_NAME = "posmul_slg_gate";

/**
 * Web Crypto API 기반 SHA-256 16진수 해시 (Edge Middleware & Node Route 공용)
 * - 쿠키에 평문 입장 코드를 저장하지 않기 위해 파생 토큰으로 사용
 */
export async function deriveAccessGateToken(code: string): Promise<string> {
  const data = new TextEncoder().encode(`posmul-game-slg-gate:v1:${code}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashBytes = new Uint8Array(hashBuffer);
  return Array.from(hashBytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 상수 시간 문자열 비교 (타이밍 공격 방지) */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * 환경변수(GAME_SLG_ACCESS_CODE / GAME_SLG_ACCESS_CODES)에서 쉼표(,)로 구분된 복수 입장 코드 목록 파싱
 * - 비밀코드/입장코드를 레포에 커밋하지 않고 Vercel/서버 env로만 관리하며 복수 코드 동시 허용
 */
export function getConfiguredAccessCodes(): ReadonlyArray<string> {
  const rawList = [
    process.env.GAME_SLG_ACCESS_CODE ?? "",
    process.env.GAME_SLG_ACCESS_CODES ?? "",
  ]
    .join(",")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return Array.from(new Set(rawList));
}

export function getConfiguredAccessCode(): string | null {
  const codes = getConfiguredAccessCodes();
  return codes.length > 0 ? codes[0]! : null;
}

/** 입력된 코드가 허용 목록 중 하나와 일치하면 해당 코드를 반환 */
export function matchConfiguredAccessCode(submitted: string): string | null {
  const trimmed = submitted.trim();
  if (!trimmed) return null;
  const codes = getConfiguredAccessCodes();
  let matched: string | null = null;
  for (const code of codes) {
    if (constantTimeEqual(trimmed, code)) {
      matched = code;
    }
  }
  return matched;
}

/** 쿠키 토큰이 허용된 입장 코드 목록 중 하나의 파생 해시와 일치하는지 검증 */
export async function verifyAccessGateCookieToken(cookieToken: string): Promise<boolean> {
  if (!cookieToken) return false;
  const codes = getConfiguredAccessCodes();
  if (codes.length === 0) return true;
  let ok = false;
  for (const code of codes) {
    const expected = await deriveAccessGateToken(code);
    if (constantTimeEqual(cookieToken, expected)) {
      ok = true;
    }
  }
  return ok;
}
