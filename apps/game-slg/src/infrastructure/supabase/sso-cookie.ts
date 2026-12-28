export function resolveCrossSubdomainCookieDomain(
  hostOrHostname?: string | null
): string | undefined {
  if (!hostOrHostname) return undefined;
  const hostname = hostOrHostname.split(":")[0]?.trim().toLowerCase() ?? "";
  if (hostname === "posmul.com" || hostname.endsWith(".posmul.com")) {
    return ".posmul.com";
  }
  return undefined;
}

export function buildPosmulSocialLoginUrl(
  provider: "google" | "naver",
  currentOrigin: string,
  currentHostname: string
): string {
  const configuredOrigin = process.env.NEXT_PUBLIC_POSMUL_WEB_URL?.trim().replace(/\/+$/, "");
  const normalizedHost = currentHostname.split(":")[0]?.trim().toLowerCase() ?? "";
  const ssoOrigin =
    configuredOrigin ||
    (normalizedHost === "posmul.com" || normalizedHost.endsWith(".posmul.com")
      ? `${new URL(currentOrigin).protocol}//posmul.com`
      : currentOrigin);
  const returnUrl = `${currentOrigin.replace(/\/+$/, "")}/`;
  return `${ssoOrigin}/api/auth/${provider}/login?next=${encodeURIComponent(returnUrl)}`;
}
