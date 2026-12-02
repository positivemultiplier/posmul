import type { Metadata, Viewport } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Analytics } from "@vercel/analytics/next";
import { StudyAuthProvider } from "@/components/auth/study-auth-provider";
import { StudyCurriculumProvider } from "@/lib/study-curriculum-store";
import { ProGardenProvider } from "@/lib/pro-garden-store";
import { GlobalUxProvider } from "@/components/mobile/global-ux-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "pro.posmul.com | Power J 스터디 · 10분 플래너 · 실시간 스터디룸 · 주택관리사 Pro",
  description:
    "목차 사진 자동구성 · 10분 타임라인 일치율 · 회독표 · 기출 1,400제 · 선지 O/X · 볼트 지식그래프 · 실시간 스터디룸 랭킹까지 하나로 연결한 Power J 수험 스터디 플랫폼",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PosMul Pro",
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    <html lang="ko">
      <body className="min-h-screen bg-[var(--hp-outer)] text-[var(--hp-text)] antialiased">
        <StudyAuthProvider>
          <StudyCurriculumProvider>
            <ProGardenProvider>
              <GlobalUxProvider>{children}</GlobalUxProvider>
            </ProGardenProvider>
          </StudyCurriculumProvider>
        </StudyAuthProvider>
        <Analytics />
        {gaId ? <GoogleAnalytics gaId={gaId} /> : null}
      </body>
    </html>
  );
}
