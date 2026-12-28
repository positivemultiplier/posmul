"use client";

import { createBrowserClient } from "@supabase/ssr";
import { resolveCrossSubdomainCookieDomain } from "./sso-cookie";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

function parseDocumentCookies(): Array<{ name: string; value: string }> {
  if (typeof document === "undefined" || !document.cookie) return [];
  return document.cookie
    .split("; ")
    .filter(Boolean)
    .map((entry) => {
      const eqIdx = entry.indexOf("=");
      if (eqIdx === -1) return { name: entry, value: "" };
      const rawName = entry.slice(0, eqIdx);
      const rawValue = entry.slice(eqIdx + 1);
      try {
        return {
          name: decodeURIComponent(rawName),
          value: decodeURIComponent(rawValue),
        };
      } catch {
        return { name: rawName, value: rawValue };
      }
    });
}

function serializeDocumentCookie(
  name: string,
  value: string,
  options?: {
    domain?: string;
    path?: string;
    maxAge?: number;
    sameSite?: "lax" | "strict" | "none" | boolean;
    secure?: boolean;
  }
): string {
  const parts = [`${encodeURIComponent(name)}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options?.path || "/"}`);
  if (options?.domain) {
    parts.push(`Domain=${options.domain}`);
  }
  if (typeof options?.maxAge === "number") {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  }
  const sameSite =
    typeof options?.sameSite === "string"
      ? options.sameSite.charAt(0).toUpperCase() + options.sameSite.slice(1)
      : "Lax";
  parts.push(`SameSite=${sameSite}`);
  if (options?.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

/**
 * game.posmul.com(Host-Only) vs .posmul.com(SSO) 중복 sb-* 쿠키 충돌 방지 정리
 */
export function purgeDuplicateHostOnlySupabaseCookies(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const cookieDomain = resolveCrossSubdomainCookieDomain(window.location.hostname);
  if (!cookieDomain) return;
  const isHttps = window.location.protocol === "https:";
  const parsed = parseDocumentCookies();
  const seenSbNames = new Set<string>();
  for (const { name } of parsed) {
    if (name.startsWith("sb-")) {
      seenSbNames.add(name);
    }
  }
  for (const name of seenSbNames) {
    document.cookie = serializeDocumentCookie(name, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
      secure: isHttps,
    });
  }
}

export function createBrowserSupabaseClient() {
  if (typeof window !== "undefined" && browserClient) {
    return browserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL 또는 NEXT_PUBLIC_SUPABASE_ANON_KEY가 누락되었습니다.");
  }

  const cookieDomain =
    typeof window !== "undefined"
      ? resolveCrossSubdomainCookieDomain(window.location.hostname)
      : undefined;
  const isHttps =
    typeof window !== "undefined" && window.location.protocol === "https:";

  if (cookieDomain && typeof document !== "undefined") {
    const parsed = parseDocumentCookies();
    const nameCounts = new Map<string, number>();
    for (const { name } of parsed) {
      nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    }
    for (const [name, count] of nameCounts.entries()) {
      if (count >= 2 && name.startsWith("sb-")) {
        document.cookie = serializeDocumentCookie(name, "", {
          path: "/",
          maxAge: 0,
          sameSite: "lax",
          secure: isHttps,
        });
      }
    }
  }

  const client = createBrowserClient(url, anonKey, {
    cookies: {
      getAll() {
        return parseDocumentCookies();
      },
      setAll(cookiesToSet) {
        if (typeof document === "undefined") return;
        for (const { name, value, options } of cookiesToSet) {
          const isRemoval = !value || options?.maxAge === 0;
          const resolvedOptions = {
            path: options?.path ?? "/",
            maxAge: options?.maxAge,
            sameSite:
              (options?.sameSite as "lax" | "strict" | "none" | undefined) ?? "lax",
            secure: options?.secure ?? isHttps,
            ...(cookieDomain ? { domain: cookieDomain } : {}),
          };
          document.cookie = serializeDocumentCookie(name, value, resolvedOptions);
          if (cookieDomain && isRemoval) {
            document.cookie = serializeDocumentCookie(name, "", {
              path: "/",
              maxAge: 0,
              sameSite: "lax",
              secure: isHttps,
            });
          }
        }
      },
    },
  });

  if (typeof window !== "undefined") {
    browserClient = client;
  }
  return client;
}
