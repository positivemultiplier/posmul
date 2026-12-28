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
