import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { resolveCrossSubdomainCookieDomain } from "./sso-cookie";

export async function createServerSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase 서버 환경변수가 설정되지 않았습니다.");
  }

  const cookieStore = await cookies();
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") || headerStore.get("host");
  const ssoDomain = resolveCrossSubdomainCookieDomain(host);

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, {
              ...options,
              ...(ssoDomain ? { domain: ssoDomain } : {}),
            });
          }
        } catch {
          // Server Component 렌더링 중 쿠키 설정은 미들웨어/액션에서 갱신됨
        }
      },
    },
  });
}
