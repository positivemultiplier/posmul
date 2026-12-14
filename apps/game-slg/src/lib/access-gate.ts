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

export function getConfiguredAccessCode(): string | null {
  const raw = process.env.GAME_SLG_ACCESS_CODE?.trim();
  return raw && raw.length > 0 ? raw : null;
}
