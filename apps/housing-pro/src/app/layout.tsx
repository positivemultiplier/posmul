import type { Metadata, Viewport } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Analytics } from "@vercel/analytics/next";
import { StudyAuthProvider } from "@/components/auth/study-auth-provider";
import { StudyCurriculumProvider } from "@/lib/study-curriculum-store";
import { ProGardenProvider } from "@/lib/pro-garden-store";
import { GlobalUxProvider } from "@/components/mobile/global-ux-provider";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://pro.posmul.com"),
  title: {
    default: "PosMul Pro | 10분 타임라인 · 목차 스캔 · 주택관리사 수험 스터디",
    template: "%s | PosMul Pro",
  },
  description:
    "목차 사진 AI 자동구성 · 10분 타임라인 일치율 · 회독표 · 기출 1,400제 · 선지 O/X · 볼트 지식그래프 · 실시간 스터디룸까지 하나로 연결한 Power J 스터디 플랫폼",
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "https://pro.posmul.com",
    siteName: "PosMul Pro",
    title: "PosMul Pro | Power J 10분 플래너 · 목차 스캔 · 기출·O/X·볼트",
    description:
      "교재 목차 사진만 찍으면 PART·단원·회독표·10분 타임라인·기출/O/X까지 3초 자동 구성되는 수험생 전용 Power J 스터디앱",
    images: [
      {
        url: "/art/garden-lush.jpg",
        width: 1200,
        height: 630,
        alt: "PosMul Pro Power J 스터디 플랫폼",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PosMul Pro | Power J 10분 타임라인 · 목차 스캔 스터디앱",
    description:
      "목차 사진 자동구성 · 10분 타임라인 · 회독표 · 기출 1,400제 · 선지 O/X · 실시간 스터디룸",
    images: ["/art/garden-lush.jpg"],
  },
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
