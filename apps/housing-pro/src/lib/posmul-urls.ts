/**
 * PosMul 본진(posmul.com) 포털 URL 빌더
 * - 프로덕션 링크에 localhost:3000 하드코딩 금지 원칙 준수
 */

export function getPosmulWebBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_POSMUL_WEB_URL?.trim();
  if (configured && configured.startsWith("http")) {
    return configured.replace(/\/+$/, "");
  }
  return "https://posmul.com";
}

export function getHealingRoomUrl(handle?: string): string {
  const base = getPosmulWebBaseUrl();
  if (handle && handle.trim()) {
    return `${base}/healing-room?visit=${encodeURIComponent(handle.trim())}`;
  }
  return `${base}/healing-room`;
}

export function getPredictionMarketUrl(): string {
  return `${getPosmulWebBaseUrl()}/prediction`;
}

export function getDonationPortalUrl(): string {
  return `${getPosmulWebBaseUrl()}/donation`;
}
