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
    default: "PosMul Pro | 주택관리사 AI 라이브 회독 코치 · 소장Pro",
    template: "%s | PosMul Pro",
  },
  description:
    "종이책 O·★·X 정밀 채점, 위장 정답 검출, 69단원 회독표·망각곡선 O/X부터 현직 관리소장 과태료 방어 법정일정까지 하나로 연결한 주택관리사 AI 플랫폼",
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "https://pro.posmul.com",
    siteName: "PosMul Pro",
    title: "PosMul Pro | 주택관리사 AI 라이브 회독 코치 · 소장Pro",
    description:
      "종이책 마킹 스캔 → 위장 정답 검출 → 69단원 회독표 · 망각곡선 O/X 자동 동기화 · 현직 소장 과태료 방어 스케줄러",
  },
  twitter: {
    card: "summary_large_image",
    title: "PosMul Pro | 주택관리사 AI 라이브 회독 코치 · 소장Pro",
    description:
      "종이책 O·★·X 스캔 채점 · 69단원 회독표 · 망각곡선 O/X · 소장Pro 과태료 방어 법정일정",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8FA" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0F17" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID;

  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('housing_pro_theme_v1');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('hp-theme-dark','dark');}if(localStorage.getItem('housing_pro_large_font_v1')==='1'){document.documentElement.classList.add('hp-font-lg');}}catch(e){}})();`,
          }}
        />
      </head>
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
